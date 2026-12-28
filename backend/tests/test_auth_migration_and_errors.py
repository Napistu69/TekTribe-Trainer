"""Passport column migration and generic HTTP 500 bodies."""
import inspect
import logging
from pathlib import Path

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from starlette.requests import Request

from app.core.database import get_db
from app.main import app, global_exception_handler

BACKEND_ROOT = Path(__file__).resolve().parents[1]
HEAD_REVISION = "f3a8c1d9e2b7"
PARENT_REVISION = "e7f2a9c4d1b8"
INCUBATOR_REVISION = "e7f2a9c4d1b8"
INCUBATOR_PARENT = "d4e8a1c7b3f2"
TOOL_TIER_REVISION = "d4e8a1c7b3f2"
TOOL_TIER_PARENT = "c8e1f4a2b6d0"
PASSPORT_REVISION = "c8e1f4a2b6d0"
PASSPORT_PARENT = "b7c1d2e3f4a5"
ALLOWED_ORIGIN = "https://tektribe-trainer.pages.dev"
DISALLOWED_ORIGIN = "https://not-on-the-allowlist.example"
LEAK = (
    "SELECT * FROM users WHERE passport_id = %(passport_id)s "
    "token=super-secret-session-token"
)


def _alembic_script() -> ScriptDirectory:
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))
    return ScriptDirectory.from_config(config)


def _request(origin: str | None) -> Request:
    headers = []
    if origin is not None:
        headers.append((b"origin", origin.encode()))
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "https",
        "path": "/boom",
        "raw_path": b"/boom",
        "query_string": b"",
        "headers": headers,
        "client": ("127.0.0.1", 123),
        "server": ("test", 443),
    }
    return Request(scope)


def _assert_scrubbed(body: str) -> None:
    assert "super-secret-session-token" not in body
    assert "SELECT" not in body
    assert "%(passport_id)s" not in body
    assert LEAK not in body
    assert "Login error:" not in body
    assert "Internal error:" not in body


async def _empty_db():
    yield None


def test_alembic_has_single_head_widening_passport_id():
    script = _alembic_script()
    heads = script.get_heads()

    assert heads == [HEAD_REVISION]

    revision = script.get_revision(HEAD_REVISION)
    assert revision.down_revision == PARENT_REVISION

    source = Path(revision.path).read_text(encoding="utf-8")
    upgrade_source = inspect.getsource(revision.module.upgrade)
    downgrade_source = inspect.getsource(revision.module.downgrade)

    assert "tektribe_id" in upgrade_source
    assert "passkey_credential_id" in upgrade_source
    assert "passkey_pubkey" in upgrade_source
    assert "display_name" in upgrade_source
    assert '"passport_id"' in upgrade_source
    assert '"email"' in upgrade_source
    assert "nullable=True" in upgrade_source
    assert "op.drop_column(" in downgrade_source
    assert '"tektribe_id"' in downgrade_source
    assert "op.drop_column(\"users\", \"passport_id\")" not in source
    assert "op.drop_column(\"users\", \"email\")" not in source
    assert revision.module.down_revision == PARENT_REVISION

    incubator = script.get_revision(INCUBATOR_REVISION)
    assert incubator.down_revision == INCUBATOR_PARENT
    incubator_source = Path(incubator.path).read_text(encoding="utf-8")
    incubator_upgrade = inspect.getsource(incubator.module.upgrade)
    incubator_downgrade = inspect.getsource(incubator.module.downgrade)
    assert "user_incubators" in incubator_upgrade
    assert "hatch_ready_at" in incubator_upgrade
    assert "hearth_permanent" in incubator_source
    assert "op.drop_table(" in incubator_downgrade
    assert '"user_incubators"' in incubator_downgrade

    tool_tier = script.get_revision(TOOL_TIER_REVISION)
    assert tool_tier.down_revision == TOOL_TIER_PARENT
    tool_upgrade = inspect.getsource(tool_tier.module.upgrade)
    tool_downgrade = inspect.getsource(tool_tier.module.downgrade)
    assert "op.add_column(" in tool_upgrade
    assert '"users"' in tool_upgrade
    assert '"equipped_tool_tier"' in tool_upgrade
    assert "sa.String(length=32)" in tool_upgrade
    assert "nullable=True" in tool_upgrade
    assert "op.drop_column(" in tool_downgrade
    assert '"equipped_tool_tier"' in tool_downgrade

    passport = script.get_revision(PASSPORT_REVISION)
    assert passport.down_revision == PASSPORT_PARENT
    passport_upgrade = inspect.getsource(passport.module.upgrade)
    passport_downgrade = inspect.getsource(passport.module.downgrade)
    passport_source = Path(passport.path).read_text(encoding="utf-8")
    assert 'op.alter_column(' in passport_upgrade
    assert '"users"' in passport_upgrade
    assert '"passport_id"' in passport_upgrade
    assert "existing_type=sa.String(length=255)" in passport_upgrade
    assert "type_=sa.Text()" in passport_upgrade
    assert "existing_nullable=False" in passport_upgrade
    assert "type_=sa.String(length=255)" in passport_downgrade
    assert "sa.Text()" in passport_source


@pytest.fixture
def login_client():
    app.dependency_overrides[get_db] = _empty_db
    client = TestClient(app)
    try:
        yield client
    finally:
        app.dependency_overrides.pop(get_db, None)


def test_exchange_unexpected_error_does_not_leak_and_keeps_cors(login_client, monkeypatch, caplog):
    async def explode(*args, **kwargs):
        raise RuntimeError(LEAK)

    monkeypatch.setattr("app.api.auth.exchange_authorization_code", explode)

    payload = {
        "code": "auth-code",
        "code_verifier": "verifier",
        "redirect_uri": "http://localhost:5173/callback",
    }

    with caplog.at_level(logging.ERROR, logger="app.api.auth"):
        allowed = login_client.post(
            "/api/auth/exchange",
            json=payload,
            headers={"Origin": ALLOWED_ORIGIN},
        )
        denied = login_client.post(
            "/api/auth/exchange",
            json=payload,
            headers={"Origin": DISALLOWED_ORIGIN},
        )

    assert allowed.status_code == 500
    assert allowed.json() == {"detail": "Authentication failed"}
    _assert_scrubbed(allowed.text)
    assert allowed.headers["access-control-allow-origin"] == ALLOWED_ORIGIN
    assert allowed.headers["access-control-allow-credentials"] == "true"

    assert denied.status_code == 500
    assert denied.json() == {"detail": "Authentication failed"}
    _assert_scrubbed(denied.text)
    # CORSMiddleware omits Access-Control-Allow-Origin for origins outside
    # the allowlist, so the browser will not expose this response.
    assert "access-control-allow-origin" not in denied.headers
    assert denied.headers.get("access-control-allow-origin") != DISALLOWED_ORIGIN

    assert LEAK in caplog.text
    assert "Unexpected error during passkey exchange" in caplog.text


def test_legacy_passport_login_returns_gone(login_client):
    response = login_client.post(
        "/api/auth/login",
        json={
            "email": "trainer@example.com",
            "passport_proof": "passport-proof",
            "wallet_address": "0xabc",
        },
    )

    assert response.status_code == 410
    assert "TekTribe Passkey" in response.json()["detail"]


@pytest.mark.asyncio
async def test_global_500_handler_scrubs_body_and_keeps_cors_allowlist(caplog):
    exc = RuntimeError(LEAK)

    with caplog.at_level(logging.ERROR, logger="app.main"):
        allowed = await global_exception_handler(_request(ALLOWED_ORIGIN), exc)
        denied = await global_exception_handler(_request(DISALLOWED_ORIGIN), exc)
        missing = await global_exception_handler(_request(None), exc)

    assert allowed.status_code == 500
    assert allowed.body == b'{"detail":"Internal server error"}'
    _assert_scrubbed(allowed.body.decode())
    assert allowed.headers["access-control-allow-origin"] == ALLOWED_ORIGIN
    assert allowed.headers["access-control-allow-credentials"] == "true"

    assert denied.status_code == 500
    _assert_scrubbed(denied.body.decode())
    assert "access-control-allow-origin" not in denied.headers
    assert "access-control-allow-credentials" not in denied.headers

    assert missing.status_code == 500
    _assert_scrubbed(missing.body.decode())
    assert "access-control-allow-origin" not in missing.headers
    assert missing.headers.get("access-control-allow-origin") != "*"

    assert LEAK in caplog.text
    assert "Unhandled exception" in caplog.text
