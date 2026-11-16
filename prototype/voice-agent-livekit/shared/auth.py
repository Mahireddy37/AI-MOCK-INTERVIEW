"""
Authentication — DPR §5/§8.3: Google Workspace SSO (primary), email
magic-link (fallback). Role resolution across the five DPR §5 roles
(candidate, faculty_reviewer, placement_officer, org_admin, platform_admin).

Google Workspace OIDC: real integration code (discovery-document fetch, JWKS
signature verification via PyJWT's PyJWKClient, standard claim validation) —
but this prototype has no real Google Workspace tenant/credentials to test
the live IdP round-trip against (see HANDOVER.md / this phase's plan for
why). Tested here against a MOCKED discovery document + a locally-generated
RSA keypair signing a token exactly the way Google's IdP would — this
confirms the verification logic itself is correct, not interoperability with
Google's actual production IdP.

Magic-link fallback: single-use, expiring tokens stored in Postgres
(magic_link_tokens table, schema.sql) — created/verified via the ADMIN pool
deliberately, since authenticating IS the pre-tenant-context operation
(there's no app.current_org_id to scope into before we know who's logging
in) — same reasoning as db.create_organization.

Session tokens issued after either auth path succeeds are this app's OWN
compact HMAC-signed token (AUTH_SECRET), not a second JWT/OIDC integration —
deliberately minimal rather than pulling in a session-token library for what
~20 lines does, same judgment call as everywhere else in this prototype.
"""
import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
from dataclasses import dataclass

import httpx
import jwt
from jwt import PyJWKClient

import db

logger = logging.getLogger("auth")

AUTH_SECRET = os.environ.get("AUTH_SECRET", "dev-only-insecure-secret-change-me")
GOOGLE_OIDC_CLIENT_ID = os.environ.get("GOOGLE_OIDC_CLIENT_ID", "")
GOOGLE_OIDC_DISCOVERY_URL = os.environ.get(
    "GOOGLE_OIDC_DISCOVERY_URL", "https://accounts.google.com/.well-known/openid-configuration"
)

MAGIC_LINK_TTL_SECONDS = 15 * 60  # short-lived, single-use
SESSION_TOKEN_TTL_SECONDS = 12 * 60 * 60  # 12h — matches DPR §9.5's cooldown scale, not tied to it

ROLES = ("candidate", "faculty_reviewer", "placement_officer", "org_admin", "platform_admin")


@dataclass
class Principal:
    user_id: str
    organization_id: str
    role: str
    email: str | None = None


# --- Google Workspace OIDC (DPR §8.3 primary path) --------------------------

_discovery_cache: dict | None = None
_jwk_client_cache: PyJWKClient | None = None


async def _get_discovery_document(discovery_url: str | None = None) -> dict:
    global _discovery_cache
    if _discovery_cache is None:
        url = discovery_url or GOOGLE_OIDC_DISCOVERY_URL
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            _discovery_cache = resp.json()
    return _discovery_cache


def _get_jwk_client(jwks_uri: str) -> PyJWKClient:
    global _jwk_client_cache
    if _jwk_client_cache is None:
        _jwk_client_cache = PyJWKClient(jwks_uri)
    return _jwk_client_cache


def reset_oidc_caches() -> None:
    """Test-only: the module-level discovery/JWKS caches would otherwise
    leak a mocked provider's state across test cases."""
    global _discovery_cache, _jwk_client_cache
    _discovery_cache = None
    _jwk_client_cache = None


async def verify_google_id_token(
    id_token: str, *, discovery_url: str | None = None, client_id: str | None = None
) -> dict | None:
    """Verifies a Workspace id_token's signature (via the discovery
    document's own JWKS endpoint) and standard claims (iss, aud, exp).
    Returns the decoded claims dict on success, None on ANY failure — an
    auth failure must never raise into a 500, it's just "not authenticated"."""
    try:
        discovery = await _get_discovery_document(discovery_url)
        jwk_client = _get_jwk_client(discovery["jwks_uri"])
        signing_key = jwk_client.get_signing_key_from_jwt(id_token)
        aud = client_id or GOOGLE_OIDC_CLIENT_ID or None
        return jwt.decode(
            id_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=aud,
            issuer=discovery.get("issuer"),
            options={"verify_aud": bool(aud)},
        )
    except Exception as e:
        logger.warning("Google id_token verification failed: %r", e)
        return None


# --- Email magic-link fallback (DPR §8.3) -----------------------------------

def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode()).hexdigest()


async def create_magic_link_token(organization_id: str, email: str) -> str:
    """Returns the RAW token (embed it in the emailed link) — only its hash
    is ever persisted."""
    raw_token = secrets.token_urlsafe(32)
    admin_pool = await db.get_admin_pool()
    await admin_pool.execute(
        """
        INSERT INTO magic_link_tokens (token_hash, organization_id, email, expires_at)
        VALUES ($1, $2, $3, now() + make_interval(secs => $4))
        """,
        _hash_token(raw_token), organization_id, email, MAGIC_LINK_TTL_SECONDS,
    )
    return raw_token


async def verify_magic_link_token(raw_token: str) -> dict | None:
    """Single-use: the UPDATE's WHERE clause and RETURNING make the
    check-and-mark-used atomic — two concurrent requests with the same
    token cannot both succeed."""
    admin_pool = await db.get_admin_pool()
    row = await admin_pool.fetchrow(
        """
        UPDATE magic_link_tokens
        SET used_at = now()
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        RETURNING organization_id, email
        """,
        _hash_token(raw_token),
    )
    return dict(row) if row else None


# --- Role resolution (DPR §5) -----------------------------------------------

async def resolve_role(organization_id: str, user_id: str, conn) -> str | None:
    """A user with an org_members row is staff (their explicit role);
    otherwise, if they have a roll_number, they're a candidate. A user with
    neither has no role in this org at all — callers must treat None as
    unauthenticated-for-this-org, never default to the weakest role."""
    staff_role = await db.get_org_member_role(organization_id, user_id, conn)
    if staff_role:
        return staff_role
    row = await conn.fetchrow(
        "SELECT roll_number FROM users WHERE id = $1 AND organization_id = $2", user_id, organization_id
    )
    if row and row["roll_number"]:
        return "candidate"
    return None


# --- Session tokens (this app's own — not Google's) -------------------------

def _sign(payload: str) -> str:
    return hmac.new(AUTH_SECRET.encode(), payload.encode(), hashlib.sha256).hexdigest()


def issue_session_token(principal: Principal) -> str:
    payload = json.dumps(
        {
            "user_id": principal.user_id,
            "organization_id": principal.organization_id,
            "role": principal.role,
            "email": principal.email,
            "exp": time.time() + SESSION_TOKEN_TTL_SECONDS,
        }
    )
    encoded = base64.urlsafe_b64encode(payload.encode()).decode()
    return f"{encoded}.{_sign(encoded)}"


def verify_session_token(token: str) -> Principal | None:
    try:
        encoded, sig = token.split(".", 1)
        if not hmac.compare_digest(sig, _sign(encoded)):
            return None
        payload = json.loads(base64.urlsafe_b64decode(encoded.encode()))
        if payload["exp"] < time.time():
            return None
        return Principal(
            user_id=payload["user_id"],
            organization_id=payload["organization_id"],
            role=payload["role"],
            email=payload.get("email"),
        )
    except Exception:
        return None
