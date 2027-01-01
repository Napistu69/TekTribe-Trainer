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
    assert len(body["nodes"]) == 23
    buried = [node for node in body["nodes"] if node.get("buried")]
    assert {node["node_id"] for node in buried} == {
        "se_buried_geode_01",
        "se_buried_geode_02",
        "se_buried_geode_03",
    }
    assert all(node["revealed"] is False for node in buried)
    assert body["active_field_companion"] == "dodo"
    assert body["sonar"]["radius_m"] == 20.0
    assert body["sonar"]["cooldown_s"] == 10.0
    assert body["sonar"]["reveal_duration_s"] == 12.0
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
    assert body["daily"]["harvests_cap"] is None
    assert body["daily"]["cap_enabled"] is False
    assert body["daily"]["harvests_today"] == 0
    assert {tool["tier"] for tool in body["tools"]} == {"stone", "metal", "tek"}

    assert requested.status_code == 200, requested.text
    assert requested.json()["active_companion"]["uuid"] == str(away.uuid)
    assert requested.json()["active_companion"]["has_3d"] is True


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
async def test_daily_cap_is_disabled_and_harvest_continues_past_40(schema_ready, no_bonus_drops):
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
        state = await client.get("/api/world/state", headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["success"] is True
    assert body["daily"]["harvests_used"] == 41
    assert body["daily"]["harvests_today"] == 41
    assert body["daily"]["harvests_cap"] is None
    assert body["daily"]["cap_enabled"] is False
    assert state.status_code == 200, state.text
    assert state.json()["daily"]["harvests_today"] == 41
    assert state.json()["daily"]["cap_enabled"] is False
    quantities = await _quantities(user.id)
    assert quantities.get("stone_chip", 0) >= 4
    assert await _redis_ttl(world_service.node_respawn_key(user.id, STONE_NODE)) > 0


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
    assert body["daily"]["harvests_today"] == 1
    assert body["daily"]["harvests_cap"] is None
    assert body["daily"]["cap_enabled"] is False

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
    copper_body = copper.json()
    ore = next(item for item in copper_body["materials"] if item["item_id"] == "copper_ore")
    # Stone copper yield min is 1; +25% rounds up to +1.
    # Legacy path: explicit Ankylo companion_uuid still awards the harness bonus
    # even when the default field companion remains Dodo.
    assert ore["quantity"] == 2
    assert copper_body["harness_bonus"] == {
        "item_id": "copper_ore",
        "amount": 1,
        "note": "Reinforced Harness +25%",
    }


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


BURIED_NODE = "se_buried_geode_01"


async def _equip_companion(client, headers, companion: str):
    return await client.post(
        "/api/world/equip",
        headers=headers,
        json={"companion": companion},
    )


@pytest.mark.asyncio
async def test_unauth_sonar_returns_401(schema_ready):
    async with await _client() as client:
        response = await client.post("/api/world/sonar", json={"x": 0, "z": 0})
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_field_companion_defaults_to_dodo_and_persists_switch(schema_ready):
    user = await _create_user()
    await _create_companion(user.id, species="dodo", name="Pip")
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        initial = await client.get("/api/world/state", headers=headers)
        switched = await _equip_companion(client, headers, "parasaur")
        after = await client.get("/api/world/state", headers=headers)
        persisted = await _redis_get(world_service.field_companion_key(user.id))
        invalid = await _equip_companion(client, headers, "phoenix")
        back = await _equip_companion(client, headers, "dodo")
        restored = await client.get("/api/world/state", headers=headers)

    assert initial.status_code == 200, initial.text
    assert initial.json()["active_field_companion"] == "dodo"
    assert switched.status_code == 200, switched.text
    assert switched.json()["active_field_companion"] == "parasaur"
    assert after.json()["active_field_companion"] == "parasaur"
    assert persisted == "parasaur"
    assert invalid.status_code == 400, invalid.text
    assert back.status_code == 200, back.text
    assert restored.json()["active_field_companion"] == "dodo"


@pytest.mark.asyncio
async def test_sonar_requires_parasaur_and_rejects_dodo(schema_ready):
    user = await _create_user()
    await _create_companion(user.id, species="dodo", name="Pip")
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        blocked = await client.post(
            "/api/world/sonar",
            headers=headers,
            json={"x": 0, "z": 0},
        )
        hidden = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(
                "unused",
                node_id=BURIED_NODE,
                strikes=6,
                client_elapsed_ms=3000,
            ),
        )

    assert blocked.status_code == 400, blocked.text
    assert "Parasaur" in blocked.json()["detail"]
    assert hidden.status_code == 409, hidden.text
    assert "concealed" in hidden.json()["detail"].lower()


@pytest.mark.asyncio
async def test_parasaur_sonar_reveals_buried_veins_with_base_tuning(
    schema_ready, no_bonus_drops, monkeypatch
):
    # The reveal window is a Redis TTL (12 s wall clock). On a loaded host a
    # single state hop can eat >8 s, expiring the key before the GET and making
    # this assertion fail for reasons unrelated to the code under test. Pin the
    # reveal TTL read so the assertion is deterministic; cooldown TTLs still use
    # the real clock.
    real_pttl = world_service._pttl_seconds

    async def _pinned_reveal_pttl(client, key):
        if key.startswith("world:sonar:reveal:"):
            return 9.0
        return await real_pttl(client, key)

    monkeypatch.setattr(world_service, "_pttl_seconds", _pinned_reveal_pttl)

    user = await _create_user()
    companion = await _create_companion(user.id, species="parasaur", name="Echo")
    await _grant_items(user.id, {"tool_metal_pickaxe": 1})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        switched = await _equip_companion(client, headers, "parasaur")
        ping = await client.post(
            "/api/world/sonar",
            headers=headers,
            json={"x": 0.0, "z": 0.0},
        )
        cooling = await client.post(
            "/api/world/sonar",
            headers=headers,
            json={"x": 0.0, "z": 0.0},
        )
        state = await client.get("/api/world/state", headers=headers)
        harvest = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(
                str(companion.uuid),
                node_id=BURIED_NODE,
                strikes=4,
                client_elapsed_ms=2000,
            ),
        )

    assert switched.status_code == 200, switched.text
    assert ping.status_code == 200, ping.text
    body = ping.json()
    assert body["radius"] == 20.0
    assert body["cooldown_s"] == 10.0
    assert body["reveal_duration_s"] == 12.0
    assert body["collar_active"] is False
    assert BURIED_NODE in body["revealed_node_ids"]
    assert {node["node_id"] for node in body["revealed_nodes"]} >= {BURIED_NODE}
    assert cooling.status_code == 429, cooling.text
    revealed = next(node for node in state.json()["nodes"] if node["node_id"] == BURIED_NODE)
    assert revealed["revealed"] is True
    assert revealed["reveal_remaining_s"] > 0
    assert harvest.status_code == 200, harvest.text
    geode = next(item for item in harvest.json()["materials"] if item["item_id"] == "mycelial_geode")
    assert 2 <= geode["quantity"] <= 3
    assert harvest.json()["collar_bonus"] is None
    assert harvest.json()["daily"]["harvests_used"] == 1


@pytest.mark.asyncio
async def test_resonance_collar_widens_sonar_and_grants_bonus(schema_ready, no_bonus_drops):
    user = await _create_user()
    companion = await _create_companion(user.id, species="parasaur", name="Echo")
    await _grant_items(
        user.id,
        {"tool_metal_pickaxe": 1, "gear_parasaur_collar": 1},
    )
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        await _equip_companion(client, headers, "parasaur")
        state = await client.get("/api/world/state", headers=headers)
        ping = await client.post(
            "/api/world/sonar",
            headers=headers,
            json={"x": -6.0, "z": 6.0},
        )
        harvest = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(
                str(companion.uuid),
                node_id=BURIED_NODE,
                strikes=4,
                client_elapsed_ms=2000,
            ),
        )

    sonar = state.json()["sonar"]
    assert sonar["collar_equipped"] is True
    assert sonar["radius_m"] == 24.0
    assert sonar["cooldown_s"] == 7.5
    assert sonar["reveal_duration_s"] == 15.0
    assert "gear_parasaur_collar" in state.json()["equipped_gear"]
    assert ping.status_code == 200, ping.text
    body = ping.json()
    assert body["radius"] == 24.0
    assert body["cooldown_s"] == 7.5
    assert body["reveal_duration_s"] == 15.0
    assert body["collar_active"] is True
    assert harvest.status_code == 200, harvest.text
    harvest_body = harvest.json()
    assert harvest_body["collar_bonus"]["amount"] == 1
    assert harvest_body["collar_bonus"]["item_id"] in {"mycelial_geode", "stonecrest_crystal"}
    assert "Resonance Collar bonus" in harvest_body["collar_bonus"]["note"]
    bonus_id = harvest_body["collar_bonus"]["item_id"]
    awarded = next(item for item in harvest_body["materials"] if item["item_id"] == bonus_id)
    if bonus_id == "mycelial_geode":
        assert awarded["quantity"] == 3
    else:
        assert awarded["quantity"] == 1


@pytest.mark.asyncio
async def test_sonar_out_of_range_does_not_reveal_far_buried_vein(schema_ready):
    user = await _create_user()
    await _create_companion(user.id)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        await _equip_companion(client, headers, "parasaur")
        ping = await client.post(
            "/api/world/sonar",
            headers=headers,
            json={"x": 18.0, "z": 18.0},
        )

    assert ping.status_code == 200, ping.text
    # Buried veins sit near the origin; an 18,18 ping is outside the 20 m base radius.
    assert BURIED_NODE not in ping.json()["revealed_node_ids"]
    assert "se_buried_geode_03" not in ping.json()["revealed_node_ids"]


@pytest.mark.asyncio
async def test_buried_vein_respects_metal_tool_and_uncapped_daily_harvests(schema_ready, no_bonus_drops):
    user = await _create_user()
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        await _equip_companion(client, headers, "parasaur")
        ping = await client.post(
            "/api/world/sonar",
            headers=headers,
            json={"x": 0, "z": 0},
        )
        stone = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(
                str(companion.uuid),
                node_id=BURIED_NODE,
                strikes=6,
                client_elapsed_ms=3000,
            ),
        )

    assert ping.status_code == 200, ping.text
    assert stone.status_code == 409, stone.text
    assert stone.json()["detail"] == "Tier too low — craft a Metal Pickaxe at the Forge"

    capped = await _create_user()
    capped_companion = await _create_companion(capped.id)
    await _grant_items(capped.id, {"tool_metal_pickaxe": 1})
    capped_headers = await _auth_headers(capped.id)
    await _redis_set(world_service.daily_harvest_key(capped.id), "40", ttl=3600)

    async with await _client() as client:
        await _equip_companion(client, capped_headers, "parasaur")
        await client.post(
            "/api/world/sonar",
            headers=capped_headers,
            json={"x": 0, "z": 0},
        )
        response = await client.post(
            "/api/world/harvest",
            headers=capped_headers,
            json=_harvest_payload(
                str(capped_companion.uuid),
                node_id=BURIED_NODE,
                strikes=4,
                client_elapsed_ms=2000,
            ),
        )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["success"] is True
    assert body["daily"]["harvests_used"] == 41
    assert body["daily"]["harvests_today"] == 41
    assert body["daily"]["harvests_cap"] is None
    assert body["daily"]["cap_enabled"] is False
    quantities = await _quantities(capped.id)
    assert quantities.get("tool_metal_pickaxe") == 1
    assert quantities.get("mycelial_geode", 0) >= 2


async def _equipped_tier(user_id: str) -> str | None:
    async with AsyncSessionLocal() as session:
        user = await session.get(User, user_id)
        return None if user is None else user.equipped_tool_tier


async def _redis_delete(key: str) -> None:
    client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        await client.delete(key)
    finally:
        await client.aclose()


@pytest.mark.asyncio
async def test_equip_persists_tool_tier_in_postgres_when_redis_is_cleared(schema_ready):
    user = await _create_user()
    await _create_companion(user.id)
    await _grant_items(user.id, {"tool_metal_pickaxe": 1, "tool_tek_pickaxe": 1})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        equipped = await client.post(
            "/api/world/equip",
            headers=headers,
            json={"tool_tier": "metal"},
        )
        assert await _equipped_tier(user.id) == "metal"
        await _redis_delete(world_service.tool_tier_key(user.id))
        state = await client.get("/api/world/state", headers=headers)
        stone = await client.post(
            "/api/world/equip",
            headers=headers,
            json={"tool_tier": "stone"},
        )
        await _redis_delete(world_service.tool_tier_key(user.id))
        after_stone = await client.get("/api/world/state", headers=headers)

    assert equipped.status_code == 200, equipped.text
    assert state.status_code == 200, state.text
    assert state.json()["tool_tier"] == "metal"
    assert stone.status_code == 200, stone.text
    assert after_stone.json()["tool_tier"] == "stone"
    assert await _equipped_tier(user.id) == "stone"
    assert await _redis_get(world_service.tool_tier_key(user.id)) is None


@pytest.mark.asyncio
async def test_dodo_satchel_bonus_requires_dodo_companion_uuid(schema_ready, monkeypatch):
    rolls = iter([0.05, 0.05])
    monkeypatch.setattr(world_service.random, "random", lambda: next(rolls, 0.99))
    monkeypatch.setattr(world_service.random, "randint", lambda a, _b: a)

    user = await _create_user()
    raptor = await _create_companion(user.id, species="raptor", name="Scout", imprint_level=40)
    dodo = await _create_companion(user.id, species="dodo", name="Pip", imprint_level=30)
    await _grant_items(user.id, {"gear_dodo_satchel": 1})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        switched = await client.post(
            "/api/world/equip",
            headers=headers,
            json={"companion": "dodo"},
        )
        state = await client.get("/api/world/state", headers=headers)
        raptor_harvest = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(raptor.uuid), node_id="se_stone_02"),
        )
        dodo_harvest = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(dodo.uuid), node_id="se_stone_03"),
        )
        unowned = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(str(uuid4()), node_id="se_stone_04"),
        )

    assert switched.status_code == 200, switched.text
    body = state.json()
    assert body["active_field_companion"] == "dodo"
    assert body["active_companion"]["uuid"] == str(dodo.uuid)
    assert body["field_companions"]["dodo"]["uuid"] == str(dodo.uuid)
    assert body["pickup_radius_bonus_m"] == 3
    assert raptor_harvest.status_code == 200, raptor_harvest.text
    assert raptor_harvest.json()["dust_gained"] == 0
    assert raptor_harvest.json()["bonus_roll"] is None
    assert dodo_harvest.status_code == 200, dodo_harvest.text
    assert dodo_harvest.json()["dust_gained"] == 2
    assert dodo_harvest.json()["bonus_roll"]["kind"] == "dodo_dust"
    assert unowned.status_code == 403, unowned.text
    assert "owned" in unowned.json()["detail"].lower()


@pytest.mark.asyncio
async def test_satchel_pickup_radius_follows_active_dodo_field_companion(schema_ready):
    user = await _create_user()
    await _create_companion(user.id, species="dodo", name="Pip")
    await _create_companion(user.id, species="parasaur", name="Echo")
    await _grant_items(user.id, {"gear_dodo_satchel": 1, "tool_tek_pickaxe": 1})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        dodo_state = await client.get("/api/world/state", headers=headers)
        await client.post(
            "/api/world/equip",
            headers=headers,
            json={"companion": "parasaur"},
        )
        parasaur_state = await client.get("/api/world/state", headers=headers)

    assert dodo_state.json()["pickup_radius_bonus_m"] == 3
    assert dodo_state.json()["tek_magnet_m"] == 2.75
    assert parasaur_state.json()["active_field_companion"] == "parasaur"
    assert parasaur_state.json()["pickup_radius_bonus_m"] == 0
    assert parasaur_state.json()["tek_magnet_m"] == 2.75
    assert parasaur_state.json()["field_companions"]["parasaur"]["species"] == "parasaur"


def _node_strikes(state_body: dict, node_id: str) -> int:
    node = next(item for item in state_body["nodes"] if item["node_id"] == node_id)
    return int(node["strikes_required"])


@pytest.mark.asyncio
async def test_ankylo_field_companion_persists_and_reduces_heavy_node_strikes(schema_ready):
    user = await _create_user()
    ankylo = await _create_companion(user.id, species="ankylo", name="Club")
    await _grant_items(user.id, {"tool_metal_pickaxe": 1})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        switched = await _equip_companion(client, headers, "ankylo")
        state = await client.get("/api/world/state", headers=headers)
        persisted = await _redis_get(world_service.field_companion_key(user.id))
        invalid = await _equip_companion(client, headers, "phoenix")
        raptor = await _equip_companion(client, headers, "raptor")

    assert switched.status_code == 200, switched.text
    assert switched.json()["active_field_companion"] == "ankylo"
    body = state.json()
    assert body["active_field_companion"] == "ankylo"
    assert body["field_companions"]["ankylo"]["uuid"] == str(ankylo.uuid)
    assert body["field_companions"]["ankylo"]["species"] == "ankylo"
    assert persisted == "ankylo"
    assert invalid.status_code == 400, invalid.text
    assert "14" in invalid.json()["detail"]
    assert raptor.status_code == 200, raptor.text
    assert raptor.json()["active_field_companion"] == "raptor"
    # Metal copper/crystal drop by 1; stone and geode stay on the tier baseline.
    assert _node_strikes(body, COPPER_NODE) == 2
    assert _node_strikes(body, CRYSTAL_NODE) == 3
    assert _node_strikes(body, STONE_NODE) == 3
    assert _node_strikes(body, GEODE_NODE) == 4


@pytest.mark.asyncio
async def test_ankylo_harness_binds_to_active_field_companion(schema_ready, no_bonus_drops):
    user = await _create_user()
    ankylo = await _create_companion(user.id, species="ankylo", name="Club")
    dodo = await _create_companion(user.id, species="dodo", name="Pip")
    parasaur = await _create_companion(user.id, species="parasaur", name="Echo")
    await _grant_items(
        user.id,
        {"tool_metal_pickaxe": 1, "gear_ankylo_harness": 1},
    )
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        await _equip_companion(client, headers, "ankylo")
        copper = await client.post(
            "/api/world/harvest",
            headers=headers,
            json={
                "zone_id": "stonecrest_edge",
                "node_id": COPPER_NODE,
                "strikes": 2,
                "companion_assisting": False,
                "client_elapsed_ms": 1200,
            },
        )
        crystal = await client.post(
            "/api/world/harvest",
            headers=headers,
            json={
                "zone_id": "stonecrest_edge",
                "node_id": CRYSTAL_NODE,
                "strikes": 3,
                "companion_assisting": False,
                "client_elapsed_ms": 1600,
            },
        )
        geode = await client.post(
            "/api/world/harvest",
            headers=headers,
            json={
                "zone_id": "stonecrest_edge",
                "node_id": GEODE_NODE,
                "strikes": 4,
                "companion_assisting": False,
                "client_elapsed_ms": 2000,
            },
        )

        await _equip_companion(client, headers, "dodo")
        dodo_copper = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(
                str(dodo.uuid),
                node_id="se_copper_02",
                strikes=3,
                client_elapsed_ms=1600,
            ),
        )
        await _equip_companion(client, headers, "parasaur")
        parasaur_copper = await client.post(
            "/api/world/harvest",
            headers=headers,
            json=_harvest_payload(
                str(parasaur.uuid),
                node_id="se_copper_03",
                strikes=3,
                client_elapsed_ms=1600,
            ),
        )

    assert copper.status_code == 200, copper.text
    copper_body = copper.json()
    copper_ore = next(item for item in copper_body["materials"] if item["item_id"] == "copper_ore")
    # Metal copper min is 5; +25% rounds up to +2.
    assert copper_ore["quantity"] == 7
    assert copper_body["harness_bonus"]["amount"] == 2
    assert copper_body["harness_bonus"]["item_id"] == "copper_ore"
    assert copper_body["harness_bonus"]["note"] == "Reinforced Harness +25%"

    assert crystal.status_code == 200, crystal.text
    crystal_body = crystal.json()
    crystal_qty = next(
        item for item in crystal_body["materials"] if item["item_id"] == "stonecrest_crystal"
    )
    # Metal crystal min is 4; +25% rounds up to +1.
    assert crystal_qty["quantity"] == 5
    assert crystal_body["harness_bonus"]["amount"] == 1
    assert crystal_body["harness_bonus"]["item_id"] == "stonecrest_crystal"

    assert geode.status_code == 200, geode.text
    geode_body = geode.json()
    geode_qty = next(item for item in geode_body["materials"] if item["item_id"] == "mycelial_geode")
    # Metal geode min is 2; +25% rounds up to +1.
    assert geode_qty["quantity"] == 3
    assert geode_body["harness_bonus"]["amount"] == 1
    assert geode_body["harness_bonus"]["item_id"] == "mycelial_geode"

    assert dodo_copper.status_code == 200, dodo_copper.text
    dodo_body = dodo_copper.json()
    dodo_ore = next(item for item in dodo_body["materials"] if item["item_id"] == "copper_ore")
    assert dodo_ore["quantity"] == 5
    assert dodo_body["harness_bonus"] is None

    assert parasaur_copper.status_code == 200, parasaur_copper.text
    parasaur_body = parasaur_copper.json()
    parasaur_ore = next(item for item in parasaur_body["materials"] if item["item_id"] == "copper_ore")
    assert parasaur_ore["quantity"] == 5
    assert parasaur_body["harness_bonus"] is None
    assert ankylo.uuid
