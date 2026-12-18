"""Focused checks for Fly health, CORS hardening, and the guides data file."""
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from starlette.requests import Request

from app.core.config import (
    DEFAULT_CORS_ORIGINS,
    Settings,
    merge_cors_origins,
)
from app.main import CORS_ALLOW_ORIGINS, app, global_exception_handler

GUIDES_PATH = Path(__file__).resolve().parents[1] / "app" / "data" / "guides_v0_1.json"
DISALLOWED_ORIGIN = "https://not-on-the-allowlist.example"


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


def test_health_returns_200_when_redis_pings(monkeypatch):
    class FakeRedis:
        async def ping(self):
            return True

        async def close(self):
            return None

    monkeypatch.setattr("redis.asyncio.from_url", lambda *args, **kwargs: FakeRedis())

    response = TestClient(app).get("/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["redis"] == "ok"


def test_health_returns_503_when_redis_ping_fails(monkeypatch):
    class FakeRedis:
        async def ping(self):
            raise ConnectionError("connection refused")

        async def close(self):
            return None

    monkeypatch.setattr("redis.asyncio.from_url", lambda *args, **kwargs: FakeRedis())

    response = TestClient(app).get("/health")

    assert response.status_code == 503
    body = response.json()
    assert body["status"] in {"degraded", "error"}
    assert body["redis"].startswith("error:")
    assert "connection refused" in body["redis"]


@pytest.mark.asyncio
async def test_global_500_sets_cors_only_for_allowed_origin():
    allowed = await global_exception_handler(
        _request("https://tektribe-trainer.pages.dev"),
        RuntimeError("boom"),
    )
    assert allowed.status_code == 500
    assert allowed.headers["access-control-allow-origin"] == "https://tektribe-trainer.pages.dev"
    assert allowed.headers["access-control-allow-credentials"] == "true"

    denied = await global_exception_handler(
        _request(DISALLOWED_ORIGIN),
        RuntimeError("boom"),
    )
    assert denied.status_code == 500
    assert "access-control-allow-origin" not in denied.headers
    assert "access-control-allow-credentials" not in denied.headers

    missing = await global_exception_handler(_request(None), RuntimeError("boom"))
    assert "access-control-allow-origin" not in missing.headers
    assert "access-control-allow-credentials" not in missing.headers
    assert missing.headers.get("access-control-allow-origin") != "*"


def test_cors_origins_env_merges_and_pages_dev_is_allowed(monkeypatch):
    assert "https://tektribe-trainer.pages.dev" in DEFAULT_CORS_ORIGINS
    assert "https://tektribe-trainer.pages.dev" in CORS_ALLOW_ORIGINS
    assert DISALLOWED_ORIGIN not in CORS_ALLOW_ORIGINS

    monkeypatch.setenv(
        "CORS_ORIGINS",
        " https://extra.example , https://tektribe-trainer.pages.dev,, ",
    )
    fresh = Settings()
    origins = merge_cors_origins(fresh.cors_origins)

    assert fresh.cors_origins.startswith(" https://extra.example")
    for origin in DEFAULT_CORS_ORIGINS:
        assert origin in origins
    assert "https://extra.example" in origins
    assert origins.count("https://tektribe-trainer.pages.dev") == 1
    assert origins.count("https://extra.example") == 1


def test_guides_v0_1_has_25_guides_and_no_covenant_counsellor():
    data = json.loads(GUIDES_PATH.read_text(encoding="utf-8"))
    guides = data["guides"]

    assert isinstance(guides, list)
    assert len(guides) == 25
    assert len({guide["id"] for guide in guides}) == 25

    def is_counsellor(value: object) -> bool:
        text = str(value).lower()
        return "covenant counsellor" in text or "covenant counselor" in text

    counsellor_guides = [
        guide
        for guide in guides
        if is_counsellor(guide.get("id")) or is_counsellor(guide.get("name"))
    ]
    assert counsellor_guides == []
    assert "Covenant Counsellor" not in json.dumps(guides)

    synergy_members = [
        member
        for synergy in data["filament_synergies"]
        for member in synergy["members"]
    ]
    assert all(not is_counsellor(member) for member in synergy_members)

    overseer = next(guide for guide in guides if guide["id"] == "overseer")
    assert overseer["default_guide"] is True
    assert overseer["transferable"] is False
    assert overseer["edition_type"] == "default_guide"

    numbered = [guide for guide in guides if guide["id"] != "overseer"]
    assert len(numbered) == 24
    assert all(guide["transferable"] is True for guide in numbered)
    assert all(guide["edition_type"] == "numbered" for guide in numbered)
    assert sum(1 for guide in guides if guide["tier"] == "apex") == 1
    assert sum(1 for guide in guides if guide["tier"] == "core") == 9
    assert sum(1 for guide in guides if guide["tier"] in {"supraliminal_triad", "wave_1"}) == 15
