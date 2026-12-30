"""
Security helpers for FastAPI routes: admin key verification and path allowlists.
"""
from __future__ import annotations
import hmac
from pathlib import Path
from fastapi import HTTPException, Request

from src.config import Config

_LOCAL_HOSTS = {"127.0.0.1", "::1", "localhost", "testclient"}


def require_admin(request: Request) -> None:
    """
    Guard state-changing and privileged endpoints.
    - When Config.ADMIN_API_KEY is configured, require a matching X-Admin-Key header.
    - When not configured, only allow requests originating from localhost.
    """
    configured_key = Config.ADMIN_API_KEY
    provided_key = request.headers.get("X-Admin-Key", "")

    if configured_key:
        if not provided_key or not hmac.compare_digest(provided_key, configured_key):
            raise HTTPException(
                status_code=401,
                detail="Admin authentication required. Provide a valid X-Admin-Key header.",
            )
        return

    client_host = request.client.host if request.client else ""
    if client_host not in _LOCAL_HOSTS:
        raise HTTPException(
            status_code=403,
            detail="Remote write access is disabled until ADMIN_API_KEY is configured on the server.",
        )


def validate_plan_json_path(path_str: str) -> Path:
    """Resolve and verify plan_json_path stays inside allowlisted directories."""
    candidate = Path(path_str)
    if not candidate.is_absolute():
        candidate = Config.BASE_DIR / candidate
    allowed = Config.get_allowed_plan_dirs()
    if not Config.is_path_within_roots(candidate, allowed):
        raise HTTPException(
            status_code=400,
            detail="plan_json_path is outside the allowed server directories.",
        )
    return candidate.resolve()


def validate_terraform_dir(path_str: str) -> Path:
    """Resolve and verify terraform_dir stays inside allowlisted directories."""
    candidate = Path(path_str)
    allowed = Config.get_allowed_terraform_dirs()
    if not Config.is_path_within_roots(candidate, allowed):
        raise HTTPException(
            status_code=400,
            detail=(
                "terraform_dir is outside the allowed server directories. "
                "Set MERIDIAN_TERRAFORM_DIR or ALLOWED_TERRAFORM_DIRS on the server."
            ),
        )
    return candidate.resolve()
