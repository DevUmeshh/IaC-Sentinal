"""
Security tests covering admin key enforcement, CORS allowlist, path allowlists, and safe defaults.
"""
from pathlib import Path
from fastapi.testclient import TestClient

from api.main import app
from api.schemas import ScanTargetRequest
import api.store as store_module
import api.routes.pipeline as pipeline_routes
import api.routes.reports as reports_routes
from api.store import ReportStore
from src.config import Config


def _isolate(tmp_path: Path, monkeypatch):
    test_db = tmp_path / "sec_test.db"
    isolated = ReportStore(db_path=test_db)
    monkeypatch.setattr(store_module, "store", isolated)
    monkeypatch.setattr(pipeline_routes, "store", isolated)
    monkeypatch.setattr(reports_routes, "store", isolated)
    monkeypatch.setattr(Config, "DB_PATH", test_db)
    monkeypatch.setattr(Config, "EXTRA_ALLOWED_TERRAFORM_DIRS", [])
    monkeypatch.setattr(Config, "EXTRA_ALLOWED_PLAN_DIRS", [])
    monkeypatch.setattr(Config, "MERIDIAN_TERRAFORM_DIR", "")
    return isolated


def test_admin_key_protects_config_and_delete(tmp_path: Path, monkeypatch):
    _isolate(tmp_path, monkeypatch)
    monkeypatch.setattr(Config, "ADMIN_API_KEY", "super-secret-admin-key")
    monkeypatch.setattr(Config, "GITHUB_REPOSITORY", "safe/repo")

    client = TestClient(app)

    # Read remains available with boolean flag only
    get_res = client.get("/api/config")
    assert get_res.status_code == 200
    assert get_res.json()["admin_auth_required"] is True
    assert "super-secret-admin-key" not in get_res.text

    # Unauthenticated POST /api/config rejected
    unauth = client.post("/api/config", json={"github_repository": "evil/repo"})
    assert unauth.status_code == 401
    assert Config.GITHUB_REPOSITORY == "safe/repo"

    # Wrong key rejected
    wrong = client.post(
        "/api/config",
        headers={"X-Admin-Key": "wrong-key"},
        json={"github_repository": "evil/repo"},
    )
    assert wrong.status_code == 401

    # Valid key succeeds
    ok = client.post(
        "/api/config",
        headers={"X-Admin-Key": "super-secret-admin-key"},
        json={"github_repository": "myorg/myrepo"},
    )
    assert ok.status_code == 200
    assert ok.json()["github_repository"] == "myorg/myrepo"

    # DELETE report requires key
    del_unauth = client.delete("/api/reports/run-missing")
    assert del_unauth.status_code == 401

    # scan-target requires key
    scan_unauth = client.post("/api/pipeline/scan-target", json={"terraform_dir": str(tmp_path)})
    assert scan_unauth.status_code == 401


def test_cors_blocks_unlisted_origins():
    client = TestClient(app)
    res = client.options(
        "/api/config",
        headers={
            "Origin": "https://evil.example",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert res.headers.get("access-control-allow-origin") != "https://evil.example"
    assert res.headers.get("access-control-allow-origin") != "*"

    allowed = client.options(
        "/api/config",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:3000"


def test_path_allowlists_reject_outside_paths(tmp_path: Path, monkeypatch):
    _isolate(tmp_path, monkeypatch)
    monkeypatch.setattr(Config, "ADMIN_API_KEY", "")

    outside_dir = tmp_path / "outside_tf"
    outside_dir.mkdir()
    (outside_dir / "main.tf").write_text('locals { x = 1 }\n', encoding="utf-8")
    outside_plan = tmp_path / "outside_plan.json"
    outside_plan.write_text('{"format_version":"1.2","resource_changes":[]}', encoding="utf-8")

    client = TestClient(app)

    res_plan = client.post(
        "/api/pipeline/run",
        json={"plan_json_path": str(outside_plan), "llm_provider": "mock", "dry_run": True},
    )
    assert res_plan.status_code == 400
    assert "allowed" in res_plan.json()["detail"].lower()

    res_fixture = client.post(
        "/api/pipeline/run",
        json={"fixture_name": "../update_plan.json", "llm_provider": "mock", "dry_run": True},
    )
    assert res_fixture.status_code == 400

    res_scan = client.post(
        "/api/pipeline/scan-target",
        json={"terraform_dir": str(outside_dir), "dry_run": True},
    )
    assert res_scan.status_code == 400
    assert "allowed" in res_scan.json()["detail"].lower()


def test_scan_target_defaults_to_dry_run_true():
    req = ScanTargetRequest(terraform_dir="terraform")
    assert req.dry_run is True
