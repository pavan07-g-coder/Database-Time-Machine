"""End-to-end API tests for DB Time Machine backend."""

import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Point config to an isolated temp SQLite database before importing app
_tmp_dir = tempfile.mkdtemp()
_test_db_path = Path(_tmp_dir) / "test_time_machine.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_test_db_path.as_posix()}"

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import seed_demo_data  # noqa: E402

test_engine = create_engine(
    os.environ["DATABASE_URL"],
    connect_args={"check_same_thread": False},
    future=True,
)
TestingSessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(scope="module")
def client():
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    db = TestingSessionLocal()
    try:
        seed_demo_data(db)
    finally:
        db.close()

    with TestClient(app) as c:
        yield c


def _login(client: TestClient, email: str, password: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_dashboard_stats(client: TestClient):
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["environment"] == "DEMO DATABASE"

    stats = client.get("/api/dashboard/stats")
    assert stats.status_code == 200
    data = stats.json()
    assert data["environment_mode"] == "DEMO DATABASE"
    assert data["total_tracked_records"] >= 15
    assert data["total_changes"] >= 30
    assert data["featured_demo_record_id"] is not None


def test_tables_and_pagination(client: TestClient):
    tables = client.get("/api/tables").json()
    names = {t["table_name"] for t in tables}
    assert {"Students", "Employees", "Products", "Orders", "Departments"}.issubset(names)

    page1 = client.get("/api/tables/Students/records?page=1&page_size=5").json()
    assert len(page1["items"]) == 5
    assert page1["total"] >= 9


def test_disallowed_table_rejected(client: TestClient):
    res = client.get("/api/tables/sqlite_master/records")
    assert res.status_code == 400


def test_rahul_complete_restore_workflow(client: TestClient):
    # 1. Locate Rahul STU001
    search = client.get("/api/search?q=STU001").json()
    assert len(search) >= 1
    rahul_id = search[0]["record_id"]

    detail = client.get(f"/api/records/{rahul_id}").json()
    assert detail["record"]["current_data"]["marks"] == 58
    assert detail["record"]["current_version"] == 3
    versions = detail["versions"]
    assert [v["version_number"] for v in versions] == [1, 2, 3]
    v1_id = versions[0]["id"]
    v3_id = versions[2]["id"]
    assert versions[0]["snapshot_data"]["marks"] == 85

    # 2. Compare v1 vs v3
    cmp_res = client.post(
        f"/api/records/{rahul_id}/compare",
        json={"source_version_id": v1_id, "target_version_id": v3_id},
    )
    assert cmp_res.status_code == 200
    marks_diff = [d for d in cmp_res.json()["diffs"] if d["field"] == "marks"][0]
    assert marks_diff["status"] == "modified"
    assert marks_diff["old_value"] == 85
    assert marks_diff["new_value"] == 58

    # 3. Verify Auditor cannot restore (RBAC enforcement + audit log)
    auditor_headers = _login(client, "auditor@dbtimemachine.dev", "Audit@123")
    preview_auditor = client.post(
        f"/api/records/{rahul_id}/restore/preview",
        headers=auditor_headers,
        json={"version_id": v1_id},
    )
    assert preview_auditor.status_code == 200
    assert preview_auditor.json()["can_restore"] is False

    blocked_restore = client.post(
        f"/api/records/{rahul_id}/restore",
        headers=auditor_headers,
        json={
            "version_id": v1_id,
            "reason": "Unauthorized restore check",
            "expected_current_version": 3,
        },
    )
    assert blocked_restore.status_code == 403

    # 4. Preview & execute restore as Restorer
    restorer_headers = _login(client, "restorer@dbtimemachine.dev", "Restore@123")
    preview = client.post(
        f"/api/records/{rahul_id}/restore/preview",
        headers=restorer_headers,
        json={"version_id": v1_id},
    )
    assert preview.status_code == 200
    assert preview.json()["can_restore"] is True
    assert preview.json()["expected_current_version"] == 3

    # Optimistic concurrency mismatch check
    conflict = client.post(
        f"/api/records/{rahul_id}/restore",
        headers=restorer_headers,
        json={
            "version_id": v1_id,
            "reason": "Marks were accidentally modified during import",
            "expected_current_version": 2,
        },
    )
    assert conflict.status_code == 409

    # Valid restore execution
    restored = client.post(
        f"/api/records/{rahul_id}/restore",
        headers=restorer_headers,
        json={
            "version_id": v1_id,
            "reason": "Marks were accidentally modified during import",
            "expected_current_version": 3,
        },
    )
    assert restored.status_code == 200, restored.text
    payload = restored.json()
    assert payload["record"]["current_data"]["marks"] == 85
    assert payload["record"]["current_version"] == 4
    assert payload["new_version"]["change_type"] == "restored"
    assert payload["restored_from_version"] == 1

    # 5. Confirm all 4 versions remain in history (never deleted!)
    history = client.get(f"/api/records/{rahul_id}/history").json()
    assert [v["version_number"] for v in history] == [1, 2, 3, 4]


def test_locked_record_protection_and_soft_delete_recovery(client: TestClient):
    admin_headers = _login(client, "admin@dbtimemachine.dev", "Admin@123")

    # Locked record STU009 cannot be edited
    locked_hits = client.get("/api/search?q=STU009").json()
    locked_id = locked_hits[0]["record_id"]
    edit_locked = client.patch(
        f"/api/records/{locked_id}",
        headers=admin_headers,
        json={"data": {"marks": 70}, "reason": "Test lock check", "expected_version": 2},
    )
    assert edit_locked.status_code == 423

    # Soft-deleted record STU008 can be recovered via Recovery Center
    deleted_hits = client.get("/api/search?q=STU008").json()
    deleted_id = deleted_hits[0]["record_id"]
    detail = client.get(f"/api/records/{deleted_id}").json()
    assert detail["record"]["is_deleted"] is True
    v1_id = detail["versions"][0]["id"]

    rec_res = client.post(
        f"/api/records/{deleted_id}/restore",
        headers=admin_headers,
        json={
            "version_id": v1_id,
            "reason": "Recovering accidentally deleted student enrollment",
            "expected_current_version": detail["record"]["current_version"],
        },
    )
    assert rec_res.status_code == 200
    assert rec_res.json()["record"]["is_deleted"] is False

    # Audit logs are append-only (DELETE must not be allowed)
    del_audit = client.delete("/api/audit-logs")
    assert del_audit.status_code in (404, 405)

    # Analytics reflects real DB data
    analytics = client.get("/api/analytics").json()
    assert analytics["totals"]["restore_success"] >= 3
    assert analytics["totals"]["restore_blocked"] >= 2
