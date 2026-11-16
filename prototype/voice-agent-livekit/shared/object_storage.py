"""
S3-compatible object storage — DPR §10/§22.1 ("Resumes, audio, code
submissions, proctoring keyframes... object storage; DB rows keep the object
key, not the payload"), added this phase (Batch 3 of the 2026-09-24 DPR
gap-closure plan).

Backed by self-hosted SeaweedFS in dev (infra/docker-compose.yml's
`objectstore` service, S3 gateway) — genuinely S3-compatible, so pointing
this at real AWS S3 later is an endpoint/credential change only
(MINIO_ENDPOINT_URL -> unset, AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY -> real
IAM creds), never a code change, same single-switch principle as
shared/llm_client.py's provider split. Originally MinIO (hence the
MINIO_*-named env vars, kept as-is — this module's own config surface, not
tied to which server implements S3 underneath) — swapped to SeaweedFS this
phase after confirming live that MinIO's Docker Hub AND quay.io images both
now refuse anonymous pulls on every tag, and its direct binary distribution
(dl.min.io) returns 410 Gone. Every operation this module uses (head_bucket/
create_bucket/put_object/get_object/delete_object/generate_presigned_url)
was re-verified against a real, live SeaweedFS S3 gateway this phase, not
just assumed API-compatible.

Uses aiobotocore (not plain boto3) for the same reason llm_client.py does for
Bedrock: genuinely async, no thread-pool offload needed, and it's already a
transitive dependency via livekit-plugins-aws, so this doesn't add a second
AWS SDK stack.

Keys are always prefixed `{organization_id}/...` (DPR §25) — `None` becomes
the literal segment `anonymous`, matching today's anonymous-candidate
fallback elsewhere in this prototype (db.py's session_scope, main.py's
resume flow), not a real tenant and never real production traffic.

What this prototype actually moves into object storage, and what it
deliberately does NOT (documented here rather than silently only doing part
of DPR's list):
  - Resumes: YES — raw uploaded file bytes, see server/main.py's upload_resume.
  - Code submissions: YES — see agent/agent.py's _persist_code_submission_safely.
  - Proctoring keyframes: N/A, not a gap — this prototype's proctoring.js has
    never captured or transmitted any image/frame data at all (face/gaze/
    attention detection all run client-side, in-browser, via MediaPipe; only
    discrete derived EVENTS are POSTed to the server, see proctoring.js's own
    module docstring). There is no keyframe payload anywhere to move.
  - Audio: N/A, not a gap — this prototype has no recording pipeline at all
    (LiveKit relays audio live; nothing calls LiveKit Egress or any other
    recorder). Building that would be a new capability, not a storage-layer
    migration of an existing one, and is out of this batch's scope.

Verified against a real, live MinIO container this phase (2026-09-24) — put/
get/presigned-URL/bucket-auto-create all actually run against
localhost:9000, not just checked against aiobotocore's API shape.
"""
import hashlib
import logging
import os

logger = logging.getLogger("object_storage")

MINIO_ENDPOINT_URL = os.environ.get("MINIO_ENDPOINT_URL", "http://localhost:9000")
MINIO_ACCESS_KEY = os.environ.get("MINIO_ACCESS_KEY", "interview_app")
MINIO_SECRET_KEY = os.environ.get("MINIO_SECRET_KEY", "localdev_minio")
MINIO_BUCKET = os.environ.get("MINIO_BUCKET", "interview-app")
# Empty/unset for real AWS S3 (region comes from the client's own config);
# only set for MinIO/other non-AWS S3-compatible endpoints, same as
# AWS_REGION being the only Bedrock-specific env var in llm_client.py.
AWS_REGION = os.environ.get("AWS_REGION", "us-east-1")

_bucket_ready = False


def object_key(organization_id: str | None, category: str, identifier: str) -> str:
    """DPR §25: every key is prefixed by organization_id. `category` is a
    fixed vocabulary (resumes | code_submissions) kept in sync with callers
    below — not enforced here since this is a pure string builder, same
    reasoning as db.py leaving column-shape enforcement to schema.sql."""
    org_segment = organization_id or "anonymous"
    return f"{org_segment}/{category}/{identifier}"


def content_hash(data: bytes) -> str:
    """Used to key resume caching (DPR §6.1's "cached by content hash") —
    re-uploading byte-identical content should reuse the same object/
    extraction rather than re-running the (paid) extraction LLM call."""
    return hashlib.sha256(data).hexdigest()


def _client_ctx():
    import aiobotocore.session
    from botocore.config import Config

    session = aiobotocore.session.get_session()
    return session.create_client(
        "s3",
        endpoint_url=MINIO_ENDPOINT_URL,
        aws_access_key_id=MINIO_ACCESS_KEY,
        aws_secret_access_key=MINIO_SECRET_KEY,
        region_name=AWS_REGION,
        # Explicit SigV4 — botocore's default varies by endpoint/region
        # detection (confirmed live: without this, a MinIO endpoint gets
        # signed with the older SigV2 scheme instead). SigV4 is the only
        # scheme real AWS S3 accepts, so pinning it here is what makes the
        # "swap the endpoint, not the code" promise in the module docstring
        # actually true.
        config=Config(signature_version="s3v4"),
    )


async def _ensure_bucket(client) -> None:
    """Idempotent, same convention as db.init_schema() — safe to call every
    time, cheap after the first real call (module-level flag avoids a HEAD
    request per put on the hot path)."""
    global _bucket_ready
    if _bucket_ready:
        return
    from botocore.exceptions import ClientError

    try:
        await client.head_bucket(Bucket=MINIO_BUCKET)
    except ClientError:
        await client.create_bucket(Bucket=MINIO_BUCKET)
    _bucket_ready = True


async def put_object(key: str, data: bytes, content_type: str = "application/octet-stream") -> None:
    async with _client_ctx() as client:
        await _ensure_bucket(client)
        await client.put_object(Bucket=MINIO_BUCKET, Key=key, Body=data, ContentType=content_type)


async def get_object(key: str) -> bytes | None:
    """Returns None (not an exception) for a missing key — callers treat a
    missing object the same as "nothing was ever stored," e.g. a legacy row
    written before this phase that has no object_key at all."""
    from botocore.exceptions import ClientError

    async with _client_ctx() as client:
        try:
            resp = await client.get_object(Bucket=MINIO_BUCKET, Key=key)
        except ClientError as e:
            if e.response.get("Error", {}).get("Code") in ("NoSuchKey", "404"):
                return None
            raise
        async with resp["Body"] as stream:
            return await stream.read()


async def delete_object(key: str) -> None:
    """Batch 9 (DPR §26.4 retention jobs, candidate-initiated deletion) — the
    first consumer of a delete here; put/get were this module's only
    operations through Batch 3. Deleting a key that never existed is a
    successful no-op (real S3/MinIO semantics), not an error — a caller
    retrying a partially-failed deletion sweep must be able to call this
    again safely."""
    async with _client_ctx() as client:
        await client.delete_object(Bucket=MINIO_BUCKET, Key=key)


async def generate_presigned_url(key: str, expires_in: int = 3600) -> str:
    """Signed, time-limited read URL — for a future reviewer-facing report
    page to link to the original resume file without proxying bytes through
    the app server. Not yet consumed by any caller (Batch 7's reports.py is
    the natural first consumer) — included now since it's a thin wrapper
    around the same client, not a separate architectural decision to defer."""
    async with _client_ctx() as client:
        return await client.generate_presigned_url(
            "get_object", Params={"Bucket": MINIO_BUCKET, "Key": key}, ExpiresIn=expires_in
        )
