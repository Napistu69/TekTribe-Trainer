"""Stonecrest Edge world state, harvest validation, and atomic rewards."""
from uuid import uuid4

import pytest
import redis.asyncio as redis
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.orm.attributes import flag_modified

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.main import app
from app.models import Base, Companion, CurrencyLedger, InventoryItem, User
from app.services import session_service, world_service

STONE_NODE = "se_stone_01"
CRYSTAL_NODE = "se_crystal_01"
UNKNOWN_NODE = "se_missing_99"


async def _ensure_schema() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def _create_user(*, with_ledger: bool = True, dust: int = 0) -> User:
    async with AsyncSessionLocal() as session:
        user = User(
            email=f"world_{uuid4().hex[:10]}@tektribe.test",
            passport_id=f"passport_{uuid4().hex[:10]}",
        )
        session.add(user)
        await session.flush()
        if with_ledger:
            session.add(
                CurrencyLedger(
                    user_id=user.id,
                    dust_balance=dust,
                    shard_balance=0,
                    cuboid_balance=0,
                    ele_balance=0,
                    transaction_log=[],
                )
            )
        await session.commit()
        await session.refresh(user)
        return user


async def _create_companion(
    user_id: str,
    *,
    species: str = "raptor",
    name: str = "Scout",
    imprint_level: int = 25,
    current_state: str = "resting",
) -> Companion:
    async with AsyncSessionLocal() as session:
        companion = Companion(
            user_id=user_id,
            species=species,
            name=name,
            life_stage="juvenile",
            imprint_level=imprint_level,
            current_state=current_state,
            mutated_stats={},
            base_stats={},
            origin_metadata={},
            color_regions={},
            personality_traits=[],
            behavioral_quirks=[],
        )
        session.add(companion)
        await session.commit()
        await session.refresh(companion)
        return companion


async def _auth_headers(user_id: str) -> dict[str, str]:
    token = f"world-token-{uuid4().hex}"
    await session_service.create_session(user_id, token)
    return {"Authorization": f"Bearer {token}"}


async def _ledger(user_id: str) -> CurrencyLedger | None:
    async with AsyncSessionLocal() as session:
        return await session.get(CurrencyLedger, user_id)


async def _quantities(user_id: str) -> dict[str, int]:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(InventoryItem).where(InventoryItem.user_id == user_id)
        )
        return {item.item_id: item.quantity for item in result.scalars().all()}


async def _redis_ttl(key: str) -> int:
    client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        ttl = await client.ttl(key)
    finally:
        await client.aclose()
    return int(ttl)


async def _redis_get(key: str) -> str | None:
    client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        return await client.get(key)
    finally:
        await client.aclose()


async def _redis_set(key: str, value: str, ttl: int | None = None) -> None:
    client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        if ttl is None:
            await client.set(key, value)
        else:
            await client.setex(key, ttl, value)
    finally:
        await client.aclose()


def _harvest_payload(companion_uuid: str, **overrides) -> dict:
    payload = {
        "zone_id": "stonecrest_edge",
        "node_id": STONE_NODE,
        "companion_uuid": companion_uuid,
        "strikes": 3,
        "companion_assisting": False,
        "client_elapsed_ms": 2400,
    }
    payload.update(overrides)
    return payload


@pytest.fixture
async def schema_ready():
    await _ensure_schema()
    session_service.redis_pool = redis.ConnectionPool.from_url(
        settings.redis_url,
        decode_responses=True,
    )
    yield
    await session_service.redis_pool.disconnect()


@pytest.fixture
def no_bonus_drops(monkeypatch):
    monkeypatch.setattr(world_service.random, "random", lambda: 0.99)
    monkeypatch.setattr(world_service.random, "randint", lambda _a, _b: 1)


@pytest.fixture
def all_bonus_drops(monkeypatch):
    monkeypatch.setattr(world_service.random, "random", lambda: 0.0)
    monkeypatch.setattr(world_service.random, "randint", lambda _a, _b: 2)


async def _client():
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


@pytest.mark.asyncio
async def test_unauth_state_and_harvest_return_401(schema_ready):
    async with await _client() as client:
        state = await client.get("/api/world/state")
        harvest = await client.post("/api/world/harvest", json=_harvest_payload("missing"))
    assert state.status_code == 401
    assert harvest.status_code == 401


@pytest.mark.asyncio
async def test_locked_imprint_24_reports_progress_and_blocks_harvest(schema_ready, no_bonus_drops):
    user = await _create_user(dust=7)
    companion = await _create_companion(user.id, imprint_level=24, name="Pebble")
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        state = await client.get("/api/world/state", headers=headers)
        harvest = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(companion.uuid)),
        )

    assert state.status_code == 200, state.text
    body = state.json()
    assert body["zone_id"] == "stonecrest_edge"
    assert body["unlocked"] is False
    assert body["unlock"] == {
        "type": "imprint_level",
        "threshold": 25,
        "best_imprint": 24,
    }
    assert body["tool_tier"] == "stone"
    assert len(body["nodes"]) == 20
    assert harvest.status_code == 403, harvest.text
    assert "25" in harvest.json()["detail"]
    ledger = await _ledger(user.id)
    assert ledger is not None
    assert ledger.dust_balance == 7
    assert await _quantities(user.id) == {}
    assert await _redis_ttl(world_service.node_respawn_key(user.id, STONE_NODE)) < 0


@pytest.mark.asyncio
async def test_state_picks_highest_imprint_idle_companion_and_reads_respawn(schema_ready):
    user = await _create_user()
    idle = await _create_companion(user.id, species="dodo", name="Pip", imprint_level=30)
    away = await _create_companion(
        user.id,
        species="ankylo",
        name="Club",
        imprint_level=40,
        current_state="on_expedition",
    )
    headers = await _auth_headers(user.id)
    await _redis_set(world_service.node_respawn_key(user.id, STONE_NODE), "1", ttl=123)

    async with await _client() as client:
        omitted = await client.get("/api/world/state", headers=headers)
        requested = await client.get(
            f"/api/world/state?companion_uuid={away.uuid}",
            headers=headers,
        )

    assert omitted.status_code == 200, omitted.text
    body = omitted.json()
    assert body["unlocked"] is True
    assert body["unlock"]["best_imprint"] == 40
    assert body["active_companion"]["uuid"] == str(idle.uuid)
    assert body["active_companion"]["has_3d"] is True
    assert body["active_guide"] == {"guide_id": "overseer", "glb": None}
    stone = next(node for node in body["nodes"] if node["node_id"] == STONE_NODE)
    assert 0 < stone["respawn_in"] <= 123
    assert body["daily"]["harvests_cap"] == 40
    assert {tool["tier"] for tool in body["tools"]} == {"stone", "metal", "tek"}

    assert requested.status_code == 200, requested.text
    assert requested.json()["active_companion"]["uuid"] == str(away.uuid)
    assert requested.json()["active_companion"]["has_3d"] is False


@pytest.mark.asyncio
async def test_unknown_node_returns_404(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)
    async with await _client() as client:
        response = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(companion.uuid), node_id=UNKNOWN_NODE),
        )
    assert response.status_code == 404, response.text


@pytest.mark.asyncio
async def test_respawning_node_returns_409_with_ttl(schema_ready, no_bonus_drops):
    user = await _create_user()
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)
    await _redis_set(world_service.node_respawn_key(user.id, STONE_NODE), "1", ttl=90)

    async with await _client() as client:
        response = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(companion.uuid)),
        )

    assert response.status_code == 409, response.text
    body = response.json()
    assert body["respawn_in"] > 0
    assert await _quantities(user.id) == {}


@pytest.mark.asyncio
async def test_crystal_requires_metal_tool(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)
    async with await _client() as client:
        response = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(
                str(companion.uuid),
                node_id=CRYSTAL_NODE,
                strikes=5,
                client_elapsed_ms=4000,
            ),
        )
    assert response.status_code == 403, response.text
    assert response.json()["detail"] == "tool_tier_too_low"


@pytest.mark.asyncio
async def test_too_few_strikes_and_non_dodo_assist_return_400(schema_ready):
    user = await _create_user()
    raptor = await _create_companion(user.id, species="raptor")
    headers = await _auth_headers(user.id)
    async with await _client() as client:
        few = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(raptor.uuid), strikes=2, client_elapsed_ms=2000),
        )
        assist = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(
                str(raptor.uuid),
                strikes=1,
                companion_assisting=True,
                client_elapsed_ms=4000,
            ),
        )
    assert few.status_code == 400, few.text
    assert assist.status_code == 400, assist.text


@pytest.mark.asyncio
async def test_dodo_assist_credit_allows_fewer_strikes(schema_ready, no_bonus_drops):
    user = await _create_user()
    dodo = await _create_companion(user.id, species="dodo", name="Pip")
    headers = await _auth_headers(user.id)
    async with await _client() as client:
        response = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(
                str(dodo.uuid),
                strikes=1,
                companion_assisting=True,
                client_elapsed_ms=4000,
            ),
        )
    assert response.status_code == 200, response.text
    assert response.json()["success"] is True


@pytest.mark.asyncio
async def test_too_fast_returns_400(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)
    async with await _client() as client:
        response = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(companion.uuid), strikes=3, client_elapsed_ms=1000),
        )
    assert response.status_code == 400, response.text
    assert response.json()["detail"] == "too_fast"


@pytest.mark.asyncio
async def test_daily_cap_returns_429(schema_ready, no_bonus_drops):
    user = await _create_user()
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)
    await _redis_set(world_service.daily_harvest_key(user.id), "40", ttl=3600)
    async with await _client() as client:
        response = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(companion.uuid)),
        )
    assert response.status_code == 429, response.text
    assert await _quantities(user.id) == {}
    assert await _redis_ttl(world_service.node_respawn_key(user.id, STONE_NODE)) < 0


@pytest.mark.asyncio
async def test_successful_harvest_commits_dust_materials_and_ledger(schema_ready, all_bonus_drops):
    user = await _create_user(dust=4)
    companion = await _create_companion(user.id, species="ankylo", name="Club")
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(companion.uuid)),
        )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["success"] is True
    assert body["node_id"] == STONE_NODE
    assert body["dust_gained"] == 1
    assert body["dust_balance"] == 5
    stone = next(item for item in body["materials"] if item["item_id"] == "stone_chip")
    assert stone["quantity"] == 3
    assert body["respawn_in"] == 600
    assert body["daily"]["harvests_used"] == 1
    assert body["daily"]["harvests_cap"] == 40

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert ledger.dust_balance == 5
    awards = [entry for entry in ledger.transaction_log if entry.get("source") == "world_harvest"]
    assert len(awards) == 1
    assert awards[0]["amount"] == 1
    assert await _quantities(user.id) == {"stone_chip": 3}
    assert await _redis_ttl(world_service.node_respawn_key(user.id, STONE_NODE)) > 0
    assert await _redis_get(world_service.daily_harvest_key(user.id)) == "1"


@pytest.mark.asyncio
async def test_inventory_failure_rolls_back_and_skips_redis(schema_ready, all_bonus_drops, monkeypatch):
    user = await _create_user(dust=40)
    async with AsyncSessionLocal() as session:
        ledger = await session.get(CurrencyLedger, user.id)
        assert ledger is not None
        ledger.transaction_log = [
            {
                "type": "award",
                "currency": "dust",
                "amount": 40,
                "source": "seed",
                "timestamp": "seeded",
            }
        ]
        flag_modified(ledger, "transaction_log")
        await session.commit()

    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)

    async def explode(*_args, **_kwargs):
        raise RuntimeError("inventory upsert failed")

    monkeypatch.setattr(world_service, "_upsert_materials", explode)

    async with await _client() as client:
        response = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(companion.uuid)),
        )

    assert response.status_code == 500, response.text
    ledger = await _ledger(user.id)
    assert ledger is not None
    assert ledger.dust_balance == 40
    assert ledger.transaction_log == [
        {
            "type": "award",
            "currency": "dust",
            "amount": 40,
            "source": "seed",
            "timestamp": "seeded",
        }
    ]
    assert await _quantities(user.id) == {}
    assert await _redis_ttl(world_service.node_respawn_key(user.id, STONE_NODE)) < 0
    assert await _redis_get(world_service.daily_harvest_key(user.id)) is None


@pytest.mark.asyncio
async def test_commit_failure_does_not_write_respawn(schema_ready, no_bonus_drops, monkeypatch):
    user = await _create_user(dust=2)
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)

    original_commit = None

    async def fail_commit(self):
        raise RuntimeError("forced commit failure")

    from sqlalchemy.ext.asyncio import AsyncSession

    original_commit = AsyncSession.commit
    monkeypatch.setattr(AsyncSession, "commit", fail_commit)

    try:
        async with await _client() as client:
            response = await client.post(
                "/api/world/harvest",
                headers=headers,
                json=_harvest_payload(str(companion.uuid)),
            )
    finally:
        monkeypatch.setattr(AsyncSession, "commit", original_commit)

    assert response.status_code == 500, response.text
    assert await _redis_ttl(world_service.node_respawn_key(user.id, STONE_NODE)) < 0
    assert await _redis_get(world_service.daily_harvest_key(user.id)) is None
    ledger = await _ledger(user.id)
    assert ledger is not None
    assert ledger.dust_balance == 2
