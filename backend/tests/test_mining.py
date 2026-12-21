"""Mining Pit unlock, Seismic Strike rewards, cooldown, and material catalog."""
import re
from uuid import uuid4

import pytest
import redis.asyncio as redis
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.main import app
from app.models import Base, Companion, CurrencyLedger, InventoryItem, User
from app.services import mining_service, session_service

MATERIAL_IDS = ("stone_chip", "copper_ore", "stonecrest_crystal", "mycelial_geode")


async def _ensure_schema() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def _create_user(*, with_ledger: bool = True, dust: int = 0) -> User:
    async with AsyncSessionLocal() as session:
        user = User(
            email=f"mine_{uuid4().hex[:10]}@tektribe.test",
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
    name: str = "Digger",
    imprint_level: int = 25,
) -> Companion:
    async with AsyncSessionLocal() as session:
        companion = Companion(
            user_id=user_id,
            species=species,
            name=name,
            life_stage="juvenile",
            imprint_level=imprint_level,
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
    token = f"mine-token-{uuid4().hex}"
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


async def _cooldown_ttl(user_id: str) -> int:
    client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        ttl = await client.ttl(f"mining_cooldown:{user_id}")
    finally:
        await client.aclose()
    return int(ttl)


def _qty(materials: list[dict], item_id: str) -> int:
    for material in materials:
        if material["item_id"] == item_id:
            return material["quantity"]
    return 0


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
    """Chance rolls miss. Guaranteed materials still drop."""
    monkeypatch.setattr(mining_service.random, "random", lambda: 0.99)


@pytest.fixture
def all_bonus_drops(monkeypatch):
    monkeypatch.setattr(mining_service.random, "random", lambda: 0.0)


async def _client():
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


@pytest.mark.asyncio
async def test_locked_imprint_24_blocks_submit_and_reports_progress(schema_ready, no_bonus_drops):
    user = await _create_user(dust=11)
    companion = await _create_companion(user.id, name="Pebble", imprint_level=24)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        status_response = await client.get("/api/mining/status", headers=headers)
        submit_response = await client.post(
            "/api/mining/submit",
            headers=headers,
            json={
                "companion_uuid": str(companion.uuid),
                "score": 90,
                "duration_seconds": 45,
            },
        )

    assert status_response.status_code == 200, status_response.text
    status_body = status_response.json()
    assert status_body["unlocked"] is False
    assert status_body["unlock"] == {
        "type": "imprint_level",
        "threshold": 25,
        "best_imprint": 24,
        "companion_uuid": str(companion.uuid),
        "companion_name": "Pebble",
    }
    assert status_body["cooldown_remaining"] == 0
    assert {item["item_id"] for item in status_body["materials"]} == set(MATERIAL_IDS)

    assert submit_response.status_code == 403, submit_response.text
    assert "25" in submit_response.json()["detail"]

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert ledger.dust_balance == 11
    assert ledger.transaction_log == []
    assert await _quantities(user.id) == {}
    assert await _cooldown_ttl(user.id) < 0


@pytest.mark.asyncio
async def test_imprint_25_unlocks_status_and_accepts_submit(schema_ready, no_bonus_drops):
    user = await _create_user(dust=0)
    veteran = await _create_companion(user.id, species="parasaur", name="Elder", imprint_level=25)
    novice = await _create_companion(user.id, species="raptor", name="Scout", imprint_level=10)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        status_response = await client.get("/api/mining/status", headers=headers)
        submit_response = await client.post(
            "/api/mining/submit",
            headers=headers,
            json={
                "companion_uuid": str(novice.uuid),
                "score": 24,
                "duration_seconds": 45,
            },
        )

    assert status_response.status_code == 200, status_response.text
    status_body = status_response.json()
    assert status_body["unlocked"] is True
    assert status_body["unlock"]["best_imprint"] == 25
    assert status_body["unlock"]["threshold"] == 25
    assert status_body["unlock"]["companion_uuid"] == str(veteran.uuid)
    assert status_body["unlock"]["companion_name"] == "Elder"
    miners = {miner["uuid"]: miner for miner in status_body["miners"]}
    assert miners[str(novice.uuid)]["bonus"] is None
    assert miners[str(veteran.uuid)]["imprint_level"] == 25

    assert submit_response.status_code == 200, submit_response.text
    body = submit_response.json()
    assert body["success"] is True
    assert body["companion_uuid"] == str(novice.uuid)
    assert body["score"] == 24
    assert body["tier"] == "rough"
    assert body["dust_gained"] == 2
    assert body["companion_bonus"] == {"species": "raptor", "applied": False}
    assert body["dust_balance"] == 2
    assert _qty(body["materials"], "stone_chip") == 1
    assert "cooldown_until" in body

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert ledger.dust_balance == 2
    awards = [entry for entry in ledger.transaction_log if entry.get("source") == "mining_seismic_strike"]
    assert len(awards) == 1
    assert awards[0]["type"] == "award"
    assert awards[0]["currency"] == "dust"
    assert awards[0]["amount"] == 2
    assert awards[0]["timestamp"]
    assert await _cooldown_ttl(user.id) > 0


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("score", "tier", "dust", "stone", "copper"),
    [
        (24, "rough", 2, 1, 0),
        (25, "steady", 5, 2, 0),
        (49, "steady", 5, 2, 0),
        (50, "clean", 8, 2, 0),
        (74, "clean", 8, 2, 0),
        (75, "resonant", 12, 3, 1),
        (89, "resonant", 12, 3, 1),
        (90, "perfect_vein", 16, 3, 1),
        (100, "perfect_vein", 16, 3, 1),
    ],
)
async def test_score_tier_boundaries(schema_ready, no_bonus_drops, score, tier, dust, stone, copper):
    user = await _create_user()
    companion = await _create_companion(user.id, species="trike", imprint_level=25)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.post(
            "/api/mining/submit",
            headers=headers,
            json={
                "companion_uuid": str(companion.uuid),
                "score": score,
                "duration_seconds": 45,
            },
        )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["tier"] == tier
    assert body["score"] == score
    assert body["dust_gained"] == dust
    assert body["dust_balance"] == dust
    assert _qty(body["materials"], "stone_chip") == stone
    assert _qty(body["materials"], "copper_ore") == copper
    assert _qty(body["materials"], "stonecrest_crystal") == 0
    assert _qty(body["materials"], "mycelial_geode") == 0
    assert body["companion_bonus"]["applied"] is False


@pytest.mark.asyncio
async def test_ankylo_bonus_boosts_dust_chips_and_crystal_chance(schema_ready, monkeypatch):
    monkeypatch.setattr(mining_service.random, "random", lambda: 0.75)
    plain_user = await _create_user()
    plain = await _create_companion(plain_user.id, species="raptor", name="Plain", imprint_level=30)
    ankylo_user = await _create_user()
    ankylo = await _create_companion(ankylo_user.id, species="Ankylo", name="Club", imprint_level=30)
    low_user = await _create_user(dust=4)
    low_ankylo = await _create_companion(low_user.id, species="ankylo", name="Peb", imprint_level=25)

    async with await _client() as client:
        plain_response = await client.post(
            "/api/mining/submit",
            headers=await _auth_headers(plain_user.id),
            json={"companion_uuid": str(plain.uuid), "score": 90, "duration_seconds": 45},
        )
        ankylo_response = await client.post(
            "/api/mining/submit",
            headers=await _auth_headers(ankylo_user.id),
            json={"companion_uuid": str(ankylo.uuid), "score": 90, "duration_seconds": 45},
        )
        low_response = await client.post(
            "/api/mining/submit",
            headers=await _auth_headers(low_user.id),
            json={"companion_uuid": str(low_ankylo.uuid), "score": 24, "duration_seconds": 45},
        )
        status_response = await client.get(
            "/api/mining/status",
            headers=await _auth_headers(ankylo_user.id),
        )

    assert plain_response.status_code == 200, plain_response.text
    plain_body = plain_response.json()
    assert plain_body["dust_gained"] == 16
    assert plain_body["companion_bonus"]["applied"] is False
    assert _qty(plain_body["materials"], "stone_chip") == 3
    assert _qty(plain_body["materials"], "copper_ore") == 1
    assert _qty(plain_body["materials"], "stonecrest_crystal") == 0
    assert _qty(plain_body["materials"], "mycelial_geode") == 0

    assert ankylo_response.status_code == 200, ankylo_response.text
    ankylo_body = ankylo_response.json()
    assert ankylo_body["dust_gained"] == 17
    assert ankylo_body["dust_balance"] == 17
    assert ankylo_body["score"] == 90
    assert ankylo_body["companion_bonus"] == {"species": "Ankylo", "applied": True}
    assert _qty(ankylo_body["materials"], "stone_chip") == 4
    assert _qty(ankylo_body["materials"], "copper_ore") == 1
    assert _qty(ankylo_body["materials"], "stonecrest_crystal") == 1
    assert _qty(ankylo_body["materials"], "mycelial_geode") == 0

    assert low_response.status_code == 200, low_response.text
    low_body = low_response.json()
    assert low_body["dust_gained"] == 2
    assert low_body["dust_balance"] == 6
    assert _qty(low_body["materials"], "stone_chip") == 2
    assert _qty(low_body["materials"], "stonecrest_crystal") == 0

    miner = next(item for item in status_response.json()["miners"] if item["uuid"] == str(ankylo.uuid))
    assert miner["bonus"]["dust_bonus_percent"] == 10
    assert miner["bonus"]["extra_stone_chip"] == 1
    assert miner["bonus"]["stonecrest_crystal_chance_bonus_pp"] == 10


@pytest.mark.asyncio
async def test_second_submit_within_cooldown_returns_429(schema_ready, no_bonus_drops):
    user = await _create_user()
    companion = await _create_companion(user.id, imprint_level=25)
    headers = await _auth_headers(user.id)
    payload = {
        "companion_uuid": str(companion.uuid),
        "score": 50,
        "duration_seconds": 45,
    }

    async with await _client() as client:
        first = await client.post("/api/mining/submit", headers=headers, json=payload)
        second = await client.post("/api/mining/submit", headers=headers, json=payload)

    assert first.status_code == 200, first.text
    assert second.status_code == 429, second.text
    detail = second.json()["detail"]
    remaining_match = re.search(r"(\d+)\s+seconds", detail)
    assert remaining_match is not None, detail
    remaining = int(remaining_match.group(1))
    assert 0 < remaining <= 7200

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert ledger.dust_balance == first.json()["dust_gained"]
    awards = [entry for entry in ledger.transaction_log if entry.get("source") == "mining_seismic_strike"]
    assert len(awards) == 1


@pytest.mark.asyncio
async def test_inventory_upsert_failure_rolls_back_dust_and_skips_cooldown(schema_ready, no_bonus_drops, monkeypatch):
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
        from sqlalchemy.orm.attributes import flag_modified
        flag_modified(ledger, "transaction_log")
        await session.commit()

    companion = await _create_companion(user.id, imprint_level=40)
    headers = await _auth_headers(user.id)

    async def explode(*_args, **_kwargs):
        raise RuntimeError("inventory upsert failed")

    monkeypatch.setattr(mining_service, "_upsert_materials", explode)

    async with await _client() as client:
        response = await client.post(
            "/api/mining/submit",
            headers=headers,
            json={
                "companion_uuid": str(companion.uuid),
                "score": 90,
                "duration_seconds": 45,
            },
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
    assert await _cooldown_ttl(user.id) < 0


@pytest.mark.asyncio
async def test_mined_materials_are_visible_unusable_and_absent_from_the_shop(
    schema_ready,
    all_bonus_drops,
):
    user = await _create_user()
    companion = await _create_companion(user.id, species="raptor", imprint_level=25)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        mined = await client.post(
            "/api/mining/submit",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "score": 100, "duration_seconds": 45},
        )
        assert mined.status_code == 200, mined.text

        bare = await client.get("/api/inventory", headers=headers)
        slashed = await client.get("/api/inventory/", headers=headers)
        used = await client.post(
            "/api/inventory/use",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "item_id": "stone_chip"},
        )
        purchased = await client.post(
            "/api/inventory/purchase",
            headers=headers,
            json={"item_id": "stone_chip", "quantity": 1},
        )
        shop = await client.get("/api/economy/shop")

    assert bare.status_code == 200, bare.text
    assert bare.status_code != 307
    assert slashed.status_code == 200, slashed.text

    expected = {
        "stone_chip": ("Stone Chip", 3),
        "copper_ore": ("Copper Ore", 1),
        "stonecrest_crystal": ("Stonecrest Crystal", 1),
        "mycelial_geode": ("Mycelial Geode", 1),
    }
    for payload in (bare.json()["items"], slashed.json()["items"]):
        found = {item["item_id"]: item for item in payload}
        for item_id, (name, quantity) in expected.items():
            assert found[item_id]["name"] == name
            assert found[item_id]["quantity"] == quantity
            assert found[item_id]["category"] == "material"

    assert used.status_code == 400, used.text
    assert purchased.status_code == 402, purchased.text
    shop_ids = {item["item_id"] for item in shop.json()}
    assert shop_ids.isdisjoint(MATERIAL_IDS)


@pytest.mark.asyncio
async def test_missing_ledger_is_created_with_the_mining_award(schema_ready, no_bonus_drops):
    user = await _create_user(with_ledger=False)
    companion = await _create_companion(user.id, imprint_level=25)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.post(
            "/api/mining/submit",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "score": 25, "duration_seconds": 45},
        )

    assert response.status_code == 200, response.text
    assert response.json()["dust_gained"] == 5
    assert response.json()["dust_balance"] == 5
    ledger = await _ledger(user.id)
    assert ledger is not None
    assert ledger.dust_balance == 5
    assert ledger.transaction_log[0]["source"] == "mining_seismic_strike"


@pytest.mark.asyncio
async def test_submit_rejects_bad_input_missing_auth_and_foreign_companions(schema_ready):
    user = await _create_user()
    other = await _create_user()
    companion = await _create_companion(user.id, imprint_level=25)
    foreign = await _create_companion(other.id, imprint_level=40)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        anonymous = await client.post(
            "/api/mining/submit",
            json={"companion_uuid": str(companion.uuid), "score": 50, "duration_seconds": 45},
        )
        anonymous_status = await client.get("/api/mining/status")
        bad_score = await client.post(
            "/api/mining/submit",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "score": 101, "duration_seconds": 45},
        )
        bad_duration = await client.post(
            "/api/mining/submit",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "score": 50, "duration_seconds": 4},
        )
        fractional = await client.post(
            "/api/mining/submit",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "score": 50.5, "duration_seconds": 45},
        )
        missing = await client.post(
            "/api/mining/submit",
            headers=headers,
            json={"companion_uuid": str(foreign.uuid), "score": 80, "duration_seconds": 45},
        )

    assert anonymous.status_code == 401
    assert anonymous_status.status_code == 401
    assert bad_score.status_code == 400
    assert bad_duration.status_code == 400
    assert fractional.status_code == 400
    assert missing.status_code == 404
    assert await _cooldown_ttl(user.id) < 0
