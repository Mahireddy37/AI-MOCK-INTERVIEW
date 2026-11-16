"""
Retention sweep — DPR §26.4, Batch 9 of the 2026-09-24 gap-closure plan.

DPR §26.4's table, and what this prototype can actually act on (some rows
are N/A — nothing to delete because nothing is ever stored, not a gap):
  - transcripts (turns) / evaluations: 24 months (default) -> deleted here.
  - audio: 30 days -> N/A, this prototype never records audio at all (see
    shared/object_storage.py's module docstring).
  - code (code_submissions + their object-storage blobs): 12 months -> deleted here.
  - proctoring keyframes: 90 days -> N/A, no keyframe/image data is ever
    captured or transmitted (proctoring.js is discrete-events-only).
  - gaze frames: never stored -> already true, nothing to delete, ever.
  - resumes: "until candidate deletion" -> NOT a timed sweep at all,
    deliberately excluded from this module; only server/main.py's
    candidate-initiated deletion endpoint removes resumes.
  - model_requests: 13 months -> deleted here.

"A simple scheduled script, not a job framework" — this module exposes one
async function (run_retention_sweep) with no scheduler/queue/cron built in;
run it however the deployment already runs scheduled scripts (a cron entry
calling `python -m retention`, a Task Scheduler job, etc. — out of scope for
this prototype to pick for a real deployment).

Object-storage blobs are ALWAYS deleted before the Postgres row that
referenced them, for the same reason server/main.py's candidate-deletion
endpoint follows the same order: a blob deleted after its DB row is gone
becomes unreachable (nothing but this sweep ever lists MinIO by key) — the
opposite order can only ever leak a blob whose DB row is already gone,
which the same sweep run (or the next one) cleans up automatically.
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

import db
import object_storage
from observability import log_event

logger = logging.getLogger("retention")

TRANSCRIPTS_EVALUATIONS_RETENTION_DAYS = 24 * 30  # DPR §26.4 default: 24 months
CODE_RETENTION_DAYS = 12 * 30                      # DPR §26.4 default: 12 months
MODEL_REQUESTS_RETENTION_DAYS = 13 * 30            # DPR §26.4 default: 13 months


async def run_retention_sweep(now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    transcripts_cutoff = now - timedelta(days=TRANSCRIPTS_EVALUATIONS_RETENTION_DAYS)
    code_cutoff = now - timedelta(days=CODE_RETENTION_DAYS)
    model_requests_cutoff = now - timedelta(days=MODEL_REQUESTS_RETENTION_DAYS)

    admin_pool = await db.get_admin_pool()
    async with admin_pool.acquire() as conn:
        code_keys = await db.get_code_submission_keys_older_than(code_cutoff, conn)
        blobs_deleted = 0
        blobs_failed = 0
        for key in code_keys:
            try:
                await object_storage.delete_object(key)
                blobs_deleted += 1
            except Exception:
                blobs_failed += 1
                logger.warning("Failed to delete object-storage blob %s during retention sweep", key, exc_info=True)

        transcript_result = await db.delete_transcripts_and_evaluations_older_than(transcripts_cutoff, conn)
        code_rows_deleted = await db.delete_code_submissions_older_than(code_cutoff, conn)
        model_requests_deleted = await db.delete_model_requests_older_than(model_requests_cutoff, conn)

    result = {
        "turns_deleted": transcript_result["turns_deleted"],
        "evaluations_deleted": transcript_result["evaluations_deleted"],
        "code_submissions_deleted": code_rows_deleted,
        "code_blobs_deleted": blobs_deleted,
        "code_blobs_failed": blobs_failed,
        "model_requests_deleted": model_requests_deleted,
    }
    log_event("retention_sweep_completed", **result)
    return result


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(run_retention_sweep())
