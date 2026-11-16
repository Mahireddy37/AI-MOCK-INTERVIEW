"""Resume sessions belong to the signed-in host user; nobody else can see or touch them."""
from resume_api.api import deps


async def test_sessions_are_private_to_their_owner(app_and_client):
    app, client = app_and_client

    app.dependency_overrides[deps.get_current_user_id] = lambda: 1
    created = (await client.post("/api/sessions")).json()
    sid = created["id"]
    assert [s["id"] for s in (await client.get("/api/sessions")).json()] == [sid]

    app.dependency_overrides[deps.get_current_user_id] = lambda: 2
    assert (await client.get("/api/sessions")).json() == []
    assert (await client.get(f"/api/sessions/{sid}")).status_code == 404
    assert (await client.get(f"/api/sessions/{sid}/export/pdf")).status_code == 404
    await client.delete(f"/api/sessions/{sid}")  # must be a no-op for a non-owner

    app.dependency_overrides[deps.get_current_user_id] = lambda: 1
    assert (await client.get(f"/api/sessions/{sid}")).status_code == 200


async def test_requests_without_a_signed_in_user_are_rejected(app_and_client):
    app, client = app_and_client
    del app.dependency_overrides[deps.get_current_user_id]
    assert (await client.get("/api/sessions")).status_code == 401
