"""Minimal auth for the demo: PBKDF2 password hashing + HMAC-signed tokens.

Local single-machine demo — the token secret is a fixed dev value. Good enough
to keep each user's data separated (every request carries a token that resolves
to exactly one user_id); not meant to be production-grade session security.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets

_SECRET = os.environ.get("DEMO_AUTH_SECRET", "demo-mock-interview-secret-change-me").encode()
_ITER = 120_000


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _ITER)
    return f"pbkdf2${_ITER}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, iters, salt_hex, dk_hex = stored.split("$")
        if scheme != "pbkdf2":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), int(iters))
        return hmac.compare_digest(dk.hex(), dk_hex)
    except Exception:
        return False


def sign_token(user_id: int) -> str:
    body = base64.urlsafe_b64encode(str(user_id).encode()).decode().rstrip("=")
    sig = hmac.new(_SECRET, body.encode(), hashlib.sha256).hexdigest()[:32]
    return f"{body}.{sig}"


def verify_token(token: str | None) -> int | None:
    if not token or "." not in token:
        return None
    body, sig = token.rsplit(".", 1)
    expected = hmac.new(_SECRET, body.encode(), hashlib.sha256).hexdigest()[:32]
    if not hmac.compare_digest(sig, expected):
        return None
    try:
        pad = "=" * (-len(body) % 4)
        return int(base64.urlsafe_b64decode(body + pad).decode())
    except Exception:
        return None
