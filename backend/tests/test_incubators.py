"""Tiered per-egg incubator economy."""
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
import redis.asyncio as redis
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.main import app
from app.models import Base, Companion, CurrencyLedger, Egg, User, UserIncubator
from app.services import session_service
from app.services.companion_service import IncubationNotReady, hatch_egg
from app.services.egg_service import pull_egg, release_egg
from app.services.incubator_service import (
    ensure_starter_incubator,
    purchase_incubator,
    start_incubation,
)
from app.services.user_service import create_user


async def _ensure_schema() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def _create_user(*, dust=0, shard=0, cuboid=0) -> User:
    async with AsyncSessionLocal() as session:
        user = User(
            email=f"inc_{uuid4().hex[:10]}@tektribe.test",
            passport_id=f"passport_{uuid4().hex[:10]}",
        )
        session.add(user)
        await session.flush()
        session.add(
            CurrencyLedger(
                user_id=user.id,
                dust_balance=dust,
                shard_balance=shard,
                cuboid_balance=cuboid,
                ele_balance=0,
                transaction_log=[],
            )
        )
        await session.commit()
        await session.refresh(user)
        return user


async def _auth_headers(user_id: str) -> dict[str, str]:
    token = f"inc-token-{uuid4().hex}"
    await session_service.create_session(user_id, token)
    return {"Authorization": f"Bearer {token}"}


def _client() -> AsyncClient:
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


async def _ledger(user_id: str) -> CurrencyLedger:
    async with AsyncSessionLocal() as session:
        ledger = await session.get(CurrencyLedger, user_id)
        assert ledger is not None
        return ledger


async def _incubators(user_id: str) -> list[UserIncubator]:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(UserIncubator).where(UserIncubator.user_id == user_id)
        )
        return list(result.scalars().all())


async def _egg(egg_uuid) -> Egg:
    async with AsyncSessionLocal() as session:
        egg = await session.get(Egg, egg_uuid)
        assert egg is not None
        return egg


@pytest.fixture
async def schema_ready():
    await _ensure_schema()
    session_service.redis_pool = redis.ConnectionPool.from_url(
        settings.redis_url,
        decode_responses=True,
    )
    yield
    await session_service.redis_pool.disconnect()


@pytest.mark.asyncio
async def test_catalog_lists_tiers_and_base_hatch_times(schema_ready):
    async with _client() as client:
        response = await client.get("/api/incubators/catalog")
    assert response.status_code == 200
    data = response.json()
    assert data["base_hatch_seconds"]["common"] == 900
    assert data["base_hatch_seconds"]["legendary"] == 43200
    types = [item["incubator_type"] for item in data["incubators"]]
    assert types == [
        "hearth_permanent",
        "ember_pod",
        "resonance_cradle",
        "tek_cryo_chamber",
        "aetheric_permanent",
    ]


@pytest.mark.asyncio
async def test_new_user_receives_starter_hearth(schema_ready):
    async with AsyncSessionLocal() as session:
        user = await create_user(
            session,
            email=f"new_{uuid4().hex[:8]}@tektribe.test",
            passport_id=f"passport_{uuid4().hex[:8]}",
            wallet_address="0x0",
        )
        result = await session.execute(
            select(UserIncubator).where(UserIncubator.user_id == user.id)
        )
        incubators = list(result.scalars().all())
    assert len(incubators) == 1
    starter = incubators[0]
    assert starter.incubator_type == "hearth_permanent"
    assert starter.is_permanent is True
    assert starter.status == "idle"
    assert starter.uses_total is None
    assert starter.uses_remaining is None
    assert starter.source == "starter"


@pytest.mark.asyncio
async def test_list_incubators_auto_grants_missing_starter(schema_ready):
    user = await _create_user()
    headers = await _auth_headers(user.id)
    async with _client() as client:
        response = await client.get("/api/incubators", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert data["owned_counts"]["hearth_permanent"] == 1
    assert data["incubators"][0]["incubator_type"] == "hearth_permanent"
    assert data["incubators"][0]["status"] == "idle"


@pytest.mark.asyncio
async def test_purchase_each_tier_deducts_currency_and_enforces_aetheric_cap(schema_ready):
    user = await _create_user(dust=200, shard=100, cuboid=200)
    headers = await _auth_headers(user.id)

    async with _client() as client:
        ember = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "ember_pod"},
        )
        cradle = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "resonance_cradle"},
        )
        tek = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "tek_cryo_chamber"},
        )
        first_aetheric = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "aetheric_permanent"},
        )
        second_aetheric = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "aetheric_permanent"},
        )
        third_aetheric = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "aetheric_permanent"},
        )
        hearth = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "hearth_permanent"},
        )

    assert ember.status_code == 200
    assert ember.json()["uses_remaining"] == 1
    assert cradle.status_code == 200
    assert cradle.json()["uses_remaining"] == 3
    assert tek.status_code == 200
    assert tek.json()["uses_remaining"] == 3
    assert first_aetheric.status_code == 200
    assert second_aetheric.status_code == 200
    assert third_aetheric.status_code == 400
    assert "cap" in third_aetheric.json()["detail"].lower()
    assert hearth.status_code == 400

    ledger = await _ledger(user.id)
    assert ledger.dust_balance == 125
    assert ledger.shard_balance == 55
    assert ledger.cuboid_balance == 65
    sinks = [entry.get("sink") for entry in (ledger.transaction_log or [])]
    assert "incubator_ember_pod" in sinks
    assert "incubator_resonance_cradle" in sinks
    assert "incubator_tek_cryo_chamber" in sinks
    assert sinks.count("incubator_aetheric_permanent") == 2


@pytest.mark.asyncio
async def test_start_incubation_locks_incubator_and_sets_hatch_ready_at(schema_ready):
    user = await _create_user()
    headers = await _auth_headers(user.id)
    async with AsyncSessionLocal() as session:
        incubator = await ensure_starter_incubator(session, user.id)
        egg = await pull_egg(session, user.id, source="standard")
        egg.rarity = "common"
        await session.commit()
        egg_uuid = egg.uuid
        incubator_uuid = incubator.uuid

    async with _client() as client:
        response = await client.post(
            f"/api/eggs/{egg_uuid}/incubate",
            headers=headers,
            json={"incubator_uuid": str(incubator_uuid)},
        )
    assert response.status_code == 200
    data = response.json()
    assert data["incubator_uuid"] == str(incubator_uuid)
    assert data["hatch_ready_at"]
    assert data["applied_speed_multiplier"] == 1.0
    assert data["is_incubating"] is True

    stored = await _egg(egg_uuid)
    assert stored.incubation_started_at is not None
    assert stored.hatch_ready_at is not None
    delta = (stored.hatch_ready_at - stored.incubation_started_at).total_seconds()
    assert 890 <= delta <= 910

    owned = await _incubators(user.id)
    hearth = next(item for item in owned if item.incubator_type == "hearth_permanent")
    assert hearth.status == "incubating"
    assert str(hearth.current_egg_uuid) == str(egg_uuid)


@pytest.mark.asyncio
async def test_premature_hatch_returns_400_with_remaining_seconds(schema_ready):
    user = await _create_user()
    headers = await _auth_headers(user.id)
    async with AsyncSessionLocal() as session:
        incubator = await ensure_starter_incubator(session, user.id)
        egg = await pull_egg(session, user.id, source="standard")
        await start_incubation(session, user.id, egg.uuid, incubator.uuid)
        egg_uuid = egg.uuid

    async with _client() as client:
        response = await client.post(f"/api/eggs/{egg_uuid}/hatch", headers=headers)
    assert response.status_code == 400
    detail = response.json()["detail"]
    assert detail["remaining_seconds"] > 0
    assert "incubating" in detail["message"].lower()


@pytest.mark.asyncio
async def test_hatch_after_ready_applies_imprint_and_releases_permanent(schema_ready):
    user = await _create_user(dust=75)
    async with AsyncSessionLocal() as session:
        await ensure_starter_incubator(session, user.id)
        ember = await purchase_incubator(session, user.id, "ember_pod")
        egg = await pull_egg(session, user.id, source="standard")
        egg = await start_incubation(session, user.id, egg.uuid, ember.uuid)
        egg.hatch_ready_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        await session.commit()
        companion = await hatch_egg(session, user.id, egg.uuid)
        ember_row = await session.get(UserIncubator, ember.uuid)
        egg_row = await session.get(Egg, egg.uuid)

    assert companion.imprint_level == 5
    assert ember_row.status == "spent"
    assert ember_row.current_egg_uuid is None
    assert ember_row.uses_remaining == 0
    assert egg_row.hatched is True
    assert egg_row.incubator_uuid is None


@pytest.mark.asyncio
async def test_hatch_releases_permanent_hearth_to_idle(schema_ready):
    user = await _create_user()
    async with AsyncSessionLocal() as session:
        incubator = await ensure_starter_incubator(session, user.id)
        egg = await pull_egg(session, user.id, source="standard")
        egg = await start_incubation(session, user.id, egg.uuid, incubator.uuid)
        egg.hatch_ready_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        await session.commit()
        companion = await hatch_egg(session, user.id, egg.uuid)
        hearth = await session.get(UserIncubator, incubator.uuid)

    assert companion.imprint_level == 0
    assert hearth.status == "idle"
    assert hearth.current_egg_uuid is None


@pytest.mark.asyncio
async def test_destroy_incubating_egg_frees_permanent_and_keeps_disposable_spent(schema_ready):
    user = await _create_user(dust=75)
    async with AsyncSessionLocal() as session:
        hearth = await ensure_starter_incubator(session, user.id)
        egg = await pull_egg(session, user.id, source="standard")
        await start_incubation(session, user.id, egg.uuid, hearth.uuid)
        shards = await release_egg(session, user.id, egg.uuid)
        await session.refresh(hearth)
        hearth_status = hearth.status
        hearth_egg = hearth.current_egg_uuid

        ember = await purchase_incubator(session, user.id, "ember_pod")
        ember_egg = await pull_egg(session, user.id, source="standard")
        await start_incubation(session, user.id, ember_egg.uuid, ember.uuid)
        await release_egg(session, user.id, ember_egg.uuid)
        await session.refresh(ember)
        ember_status = ember.status
        ember_remaining = ember.uses_remaining
        ember_current = ember.current_egg_uuid

        cradle_user_egg = await pull_egg(session, user.id, source="standard")
        # Permanent incubator is idle again and can take another egg.
        reused = await start_incubation(session, user.id, cradle_user_egg.uuid, hearth.uuid)

    assert shards is not None
    assert hearth_status == "idle"
    assert hearth_egg is None
    assert ember_status == "spent"
    assert ember_remaining == 0
    assert ember_current is None
    assert reused.incubator_uuid is not None


@pytest.mark.asyncio
async def test_tek_cryo_rarity_upgrade_caps_at_legendary(schema_ready, monkeypatch):
    user = await _create_user(cuboid=15)
    monkeypatch.setattr("app.services.companion_service.secrets.randbelow", lambda _n: 0)

    async with AsyncSessionLocal() as session:
        await ensure_starter_incubator(session, user.id)
        tek = await purchase_incubator(session, user.id, "tek_cryo_chamber")
        egg = await pull_egg(session, user.id, source="standard")
        egg.rarity = "epic"
        egg.species = "argent"
        await session.commit()
        egg = await start_incubation(session, user.id, egg.uuid, tek.uuid)
        egg.hatch_ready_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        await session.commit()
        companion = await hatch_egg(session, user.id, egg.uuid)
        tek_row = await session.get(UserIncubator, tek.uuid)

    assert companion.rarity == "legendary"
    assert companion.imprint_level == 15
    assert tek_row.status == "idle"
    assert tek_row.uses_remaining == 2


@pytest.mark.asyncio
async def test_hatch_without_incubator_is_rejected(schema_ready):
    user = await _create_user()
    async with AsyncSessionLocal() as session:
        egg = await pull_egg(session, user.id, source="standard")
        with pytest.raises(ValueError, match="incubated"):
            await hatch_egg(session, user.id, egg.uuid)
        egg.hatch_ready_at = datetime.now(timezone.utc) + timedelta(minutes=5)
        # Still no incubator assigned.
        with pytest.raises(ValueError, match="incubated"):
            await hatch_egg(session, user.id, egg.uuid)

    # Silence unused import warning if IncubationNotReady is referenced by type checkers.
    assert IncubationNotReady is not None
    assert Companion is not None
