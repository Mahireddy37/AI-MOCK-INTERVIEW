"""
Roster import idempotency — DPR §8.3 ("the same file uploaded twice creates
no duplicates"), formalized as a permanent regression test (Batch 10).
Exercises shared/db.py's upsert_roster_row directly against a live Postgres
(same live-infra requirement as test_tenancy_isolation.py) rather than going
through the HTTP layer — server/main.py's /api/roster is a thin CSV-parsing
wrapper around this same function, already covered by this session's manual
HTTP checks; this test isolates the actual idempotency guarantee.

Run with: python tests/test_roster_idempotency.py
"""
import asyncio
import os
import sys
import uuid
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "shared"))
os.environ.setdefault("DATABASE_URL", "postgresql://interview_app_rls:localdev_rls@localhost:55432/interview_app")
os.environ.setdefault("ADMIN_DATABASE_URL", "postgresql://interview_app:localdev@localhost:55432/interview_app")

import db


async def main() -> None:
    await db.init_schema()
    org_id = str(uuid.uuid4())
    await db.create_organization(org_id, "Roster Idempotency Org")

    async with db.org_scope(org_id) as conn:
        # "Upload" the same roster row three times — same (organization_id,
        # roll_number), everything else identical.
        user_ids = set()
        for _ in range(3):
            uid = await db.upsert_roster_row(org_id, "2026CS001", "Priya Sharma", "priya@example.edu", date(2007, 3, 14), conn)
            user_ids.add(uid)
        assert len(user_ids) == 1, f"expected exactly one user id across 3 uploads, got {user_ids}"

        rows = await conn.fetch("SELECT id FROM users WHERE organization_id = $1 AND roll_number = $2", org_id, "2026CS001")
        assert len(rows) == 1, f"expected exactly one users row, found {len(rows)}"
    print("PASS: re-uploading the same roll_number 3x creates exactly one user row")

    # A re-upload that CHANGES a field (e.g. corrected name) updates in
    # place rather than creating a second row.
    async with db.org_scope(org_id) as conn:
        uid_again = await db.upsert_roster_row(org_id, "2026CS001", "Priya Sharma (corrected)", "priya@example.edu", date(2007, 3, 14), conn)
        assert uid_again in user_ids
        row = await conn.fetchrow("SELECT full_name FROM users WHERE id = $1", uid_again)
        assert row["full_name"] == "Priya Sharma (corrected)"
        count = await conn.fetchval("SELECT count(*) FROM users WHERE organization_id = $1 AND roll_number = $2", org_id, "2026CS001")
        assert count == 1
    print("PASS: a corrected re-upload updates the existing row in place, still exactly one row")

    # A different roll_number in the SAME org is a genuinely new row.
    async with db.org_scope(org_id) as conn:
        other_uid = await db.upsert_roster_row(org_id, "2026CS002", "Rahul Verma", "rahul@example.edu", date(2007, 6, 1), conn)
        assert other_uid not in user_ids
        count = await conn.fetchval("SELECT count(*) FROM users WHERE organization_id = $1", org_id)
        assert count == 2
    print("PASS: a different roll_number creates a genuinely new row (2 total)")

    await db.close_pool()
    print("ALL ROSTER IDEMPOTENCY CHECKS PASSED")


if __name__ == "__main__":
    asyncio.run(main())
