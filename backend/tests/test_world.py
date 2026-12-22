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
    monkeypatch.setattr(world_service.random, "randint", lambda a, _b: a)


@pytest.fixture
def all_bonus_drops(monkeypatch):
    monkeypatch.setattr(world_service.random, "random", lambda: 0.0)
    monkeypatch.setattr(world_service.random, "randint", lambda _a, b: b)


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
    assert response.status_code == 409, response.text
    assert response.json()["detail"] == "Tier too low — craft a Metal Pickaxe at the Forge"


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
    assert body["dust_gained"] == 0
    assert body["dust_balance"] == 4
    stone = next(item for item in body["materials"] if item["item_id"] == "stone_chip")
    assert stone["quantity"] == 6
    assert body["respawn_in"] == 600
    assert body["daily"]["harvests_used"] == 1
    assert body["daily"]["harvests_cap"] == 40

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert ledger.dust_balance == 4
    awards = [entry for entry in ledger.transaction_log if entry.get("source") == "world_harvest"]
    assert awards == []
    assert await _quantities(user.id) == {"stone_chip": 6}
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


async def _grant_items(user_id: str, items: dict[str, int]) -> None:
    async with AsyncSessionLocal() as session:
        for item_id, quantity in items.items():
            session.add(
                InventoryItem(
                    user_id=user_id,
                    item_id=item_id,
                    quantity=quantity,
                )
            )
        await session.commit()


GEODE_NODE = "se_geode_01"
COPPER_NODE = "se_copper_01"


@pytest.mark.asyncio
async def test_state_includes_equipped_gear_and_unlocked_tools(schema_ready):
    user = await _create_user()
    await _create_companion(user.id)
    await _grant_items(user.id, {"tool_metal_pickaxe": 1, "gear_dodo_satchel": 1})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.get("/api/world/state", headers=headers)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["tool_tier"] == "metal"
    unlocked = {tool["tier"]: tool["unlocked"] for tool in body["tools"]}
    assert unlocked == {"stone": True, "metal": True, "tek": False}
    assert body["equipped_gear"] == ["gear_dodo_satchel"]
    geode = next(node for node in body["nodes"] if node["node_id"] == GEODE_NODE)
    assert geode["min_tool"] == "metal"


@pytest.mark.asyncio
async def test_equip_requires_unlocked_tier_and_persists(schema_ready):
    user = await _create_user()
    await _create_companion(user.id)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        locked = await client.post(
            "/api/world/equip",
            headers=headers,
            json={"tool_tier": "metal"},
        )
        await _grant_items(user.id, {"tool_tek_pickaxe": 1})
        metal = await client.post(
            "/api/world/equip",
            headers=headers,
            json={"tool_tier": "metal"},
        )
        tek = await client.post(
            "/api/world/equip",
            headers=headers,
            json={"tool_tier": "tek"},
        )
        stone = await client.post(
            "/api/world/equip",
            headers=headers,
            json={"tool_tier": "stone"},
        )
        state = await client.get("/api/world/state", headers=headers)

    assert locked.status_code == 403, locked.text
    assert metal.status_code == 200, metal.text
    assert metal.json() == {"success": True, "tool_tier": "metal"}
    assert tek.json()["tool_tier"] == "tek"
    assert stone.json()["tool_tier"] == "stone"
    assert await _redis_get(world_service.tool_tier_key(user.id)) == "stone"
    assert state.json()["tool_tier"] == "stone"
    unlocked = {tool["tier"]: tool["unlocked"] for tool in state.json()["tools"]}
    assert unlocked["metal"] is True
    assert unlocked["tek"] is True


@pytest.mark.asyncio
async def test_metal_pickaxe_unlocks_mycelial_geode(schema_ready, no_bonus_drops):
    user = await _create_user()
    companion = await _create_companion(user.id)
    await _grant_items(user.id, {"tool_metal_pickaxe": 1})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        blocked = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(
                str(companion.uuid),
                node_id=GEODE_NODE,
                strikes=4,
                client_elapsed_ms=2000,
            ),
        )
        # Stone is still equipped until we switch, and geode needs metal.
        # Owning metal auto-falls back to highest unlocked when Redis is empty.
        ok = blocked

    # Redis empty → highest unlocked is metal, so the first harvest should succeed.
    assert ok.status_code == 200, ok.text
    body = ok.json()
    geode = next(item for item in body["materials"] if item["item_id"] == "mycelial_geode")
    assert 2 <= geode["quantity"] <= 3
    assert body["tool_tier"] == "metal"


@pytest.mark.asyncio
async def test_stone_pickaxe_rejects_geode_with_409(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)
    async with await _client() as client:
        response = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(
                str(companion.uuid),
                node_id=GEODE_NODE,
                strikes=6,
                client_elapsed_ms=3000,
            ),
        )
    assert response.status_code == 409, response.text
    assert response.json()["detail"] == "Tier too low — craft a Metal Pickaxe at the Forge"


@pytest.mark.asyncio
async def test_tek_harvest_awards_bonus_dust_or_shard(schema_ready, monkeypatch):
    user = await _create_user(dust=0)
    companion = await _create_companion(user.id)
    await _grant_items(user.id, {"tool_tek_pickaxe": 1})
    headers = await _auth_headers(user.id)

    monkeypatch.setattr(world_service.random, "randint", lambda a, _b: a)
    monkeypatch.setattr(world_service.random, "random", lambda: 0.99)

    async with await _client() as client:
        dust_roll = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(companion.uuid), strikes=2, client_elapsed_ms=900),
        )

    assert dust_roll.status_code == 200, dust_roll.text
    dust_body = dust_roll.json()
    assert dust_body["dust_gained"] == 3
    assert dust_body["shards_gained"] == 0
    assert dust_body["bonus_roll"] == {"kind": "dust", "amount": 3}
    stone = next(item for item in dust_body["materials"] if item["item_id"] == "stone_chip")
    assert stone["quantity"] == 12

    user2 = await _create_user(dust=0)
    companion2 = await _create_companion(user2.id)
    await _grant_items(user2.id, {"tool_tek_pickaxe": 1})
    headers2 = await _auth_headers(user2.id)
    monkeypatch.setattr(world_service.random, "random", lambda: 0.0)

    async with await _client() as client:
        shard_roll = await client.post(
            "/api/world/harvest",
            headers=headers2,
            json=_harvest_payload(str(companion2.uuid), strikes=2, client_elapsed_ms=900),
        )

    assert shard_roll.status_code == 200, shard_roll.text
    shard_body = shard_roll.json()
    assert shard_body["shards_gained"] == 1
    assert shard_body["bonus_roll"]["kind"] == "shard"
    ledger = await _ledger(user2.id)
    assert ledger is not None
    assert ledger.shard_balance == 1


@pytest.mark.asyncio
async def test_dodo_satchel_and_ankylo_harness_passives(schema_ready, monkeypatch):
    rolls = iter([0.05, 0.99])
    monkeypatch.setattr(world_service.random, "random", lambda: next(rolls, 0.99))
    monkeypatch.setattr(world_service.random, "randint", lambda a, _b: a)

    dodo_user = await _create_user()
    dodo = await _create_companion(dodo_user.id, species="dodo", name="Pip")
    await _grant_items(dodo_user.id, {"gear_dodo_satchel": 1})
    dodo_headers = await _auth_headers(dodo_user.id)

    async with await _client() as client:
        dodo_harvest = await client.post(
            "/api/world/harvest",
            headers=dodo_headers,
            json=_harvest_payload(str(dodo.uuid)),
        )

    assert dodo_harvest.status_code == 200, dodo_harvest.text
    dodo_body = dodo_harvest.json()
    assert dodo_body["dust_gained"] == 2
    assert dodo_body["bonus_roll"]["kind"] == "dodo_dust"

    ankylo_user = await _create_user()
    ankylo = await _create_companion(ankylo_user.id, species="ankylo", name="Club")
    await _grant_items(ankylo_user.id, {"gear_ankylo_harness": 1})
    ankylo_headers = await _auth_headers(ankylo_user.id)

    async with await _client() as client:
        copper = await client.post(
            "/api/world/harvest",
            headers=ankylo_headers,
            json=_harvest_payload(
                str(ankylo.uuid),
                node_id=COPPER_NODE,
                strikes=4,
                client_elapsed_ms=2000,
            ),
        )

    assert copper.status_code == 200, copper.text
    ore = next(item for item in copper.json()["materials"] if item["item_id"] == "copper_ore")
    # Stone copper yield min is 1; +25% rounds up to +1.
    assert ore["quantity"] == 2


@pytest.mark.asyncio
async def test_tek_swing_cadence_is_not_rejected_as_too_fast(schema_ready, no_bonus_drops):
    user = await _create_user()
    companion = await _create_companion(user.id)
    await _grant_items(user.id, {"tool_tek_pickaxe": 1})
    headers = await _auth_headers(user.id)
    async with await _client() as client:
        response = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(companion.uuid), strikes=2, client_elapsed_ms=900),
        )
    assert response.status_code == 200, response.text
