"""Inventory use: care items, elixir persistence, expedition blocks, and rollback."""
from uuid import uuid4

import pytest
import redis.asyncio as redis
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.main import app
from app.models import Base, CareState, Companion, CurrencyLedger, InventoryItem, User
from app.services import session_service


SPONGE_DUST = 6
CARE_KIT_DUST = 13
STARTING_DUST = 40


async def _ensure_schema() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def _create_user(dust: int = STARTING_DUST) -> User:
    async with AsyncSessionLocal() as session:
        user = User(
            email=f"use_{uuid4().hex[:10]}@tektribe.test",
            passport_id=f"passport_{uuid4().hex[:10]}",
        )
        session.add(user)
        await session.flush()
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
    imprint_level: int = 20,
    current_state: str = "resting",
    origin_metadata: dict | None = None,
    hunger: float = 0.2,
    energy: float = 0.2,
    morale: float = 0.2,
    cleanliness: float = 0.2,
) -> Companion:
    async with AsyncSessionLocal() as session:
        companion = Companion(
            user_id=user_id,
            species=species,
            name="Tester",
            life_stage="adult",
            imprint_level=imprint_level,
            current_state=current_state,
            mutated_stats={},
            base_stats={},
            origin_metadata=origin_metadata or {},
            color_regions={},
            personality_traits=[],
            behavioral_quirks=[],
        )
        session.add(companion)
        await session.flush()
        session.add(
            CareState(
                companion_uuid=companion.uuid,
                hunger=hunger,
                energy=energy,
                morale=morale,
                cleanliness=cleanliness,
            )
        )
        await session.commit()
        await session.refresh(companion)
        return companion


async def _grant_item(user_id: str, item_id: str, quantity: int = 1) -> None:
    async with AsyncSessionLocal() as session:
        session.add(
            InventoryItem(
                user_id=user_id,
                item_id=item_id,
                quantity=quantity,
            )
        )
        await session.commit()


async def _auth_headers(user_id: str) -> dict[str, str]:
    token = f"use-token-{uuid4().hex}"
    await session_service.create_session(user_id, token)
    return {"Authorization": f"Bearer {token}"}


async def _ledger(user_id: str) -> CurrencyLedger:
    async with AsyncSessionLocal() as session:
        ledger = await session.get(CurrencyLedger, user_id)
        assert ledger is not None
        return ledger


async def _inventory_quantity(user_id: str, item_id: str) -> int:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(InventoryItem).where(
                InventoryItem.user_id == user_id,
                InventoryItem.item_id == item_id,
            )
        )
        item = result.scalar_one_or_none()
        return 0 if item is None else item.quantity


async def _companion_row(companion_uuid) -> Companion:
    async with AsyncSessionLocal() as session:
        companion = await session.get(Companion, companion_uuid)
        assert companion is not None
        return companion


async def _care_state(companion_uuid) -> CareState:
    async with AsyncSessionLocal() as session:
        care_state = await session.get(CareState, companion_uuid)
        assert care_state is not None
        return care_state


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
async def test_use_sponge_restores_cleanliness_awards_dust_and_decrements(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id, cleanliness=0.1)
    await _grant_item(user.id, "sponge", 2)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/inventory/use",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "item_id": "sponge"},
        )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["success"] is True
    assert body["dust_gained"] == SPONGE_DUST
    assert body["care_state"]["cleanliness"] == 1.0

    care_state = await _care_state(companion.uuid)
    assert care_state.cleanliness == 1.0
    assert await _inventory_quantity(user.id, "sponge") == 1

    ledger = await _ledger(user.id)
    assert ledger.dust_balance == STARTING_DUST + SPONGE_DUST
    awards = [
        entry
        for entry in (ledger.transaction_log or [])
        if entry.get("source") == "care_care_sponge"
    ]
    assert len(awards) == 1
    assert awards[0]["amount"] == SPONGE_DUST


@pytest.mark.asyncio
async def test_use_imprint_elixir_caps_imprint_and_rejects_second_use(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id, imprint_level=70)
    await _grant_item(user.id, "imprint_elixir", 2)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        first = await client.post(
            "/api/inventory/use",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "item_id": "imprint_elixir"},
        )
        second = await client.post(
            "/api/inventory/use",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "item_id": "imprint_elixir"},
        )

    assert first.status_code == 200, first.text
    assert first.json()["imprint_level"] == 100
    assert first.json()["dust_gained"] == 0

    persisted = await _companion_row(companion.uuid)
    assert persisted.imprint_level == 100
    assert persisted.origin_metadata.get("_imprint_elixir_used") is True

    assert second.status_code == 400, second.text
    assert "already used" in second.json()["detail"].lower()
    assert await _inventory_quantity(user.id, "imprint_elixir") == 1

    ledger = await _ledger(user.id)
    assert ledger.dust_balance == STARTING_DUST


@pytest.mark.asyncio
async def test_use_care_kit_boosts_all_meters_awards_dust_and_decrements(schema_ready):
    user = await _create_user()
    companion = await _create_companion(
        user.id,
        hunger=0.2,
        energy=0.5,
        morale=0.1,
        cleanliness=0.4,
    )
    await _grant_item(user.id, "care_kit", 1)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/inventory/use",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "item_id": "care_kit"},
        )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["dust_gained"] == CARE_KIT_DUST
    assert body["care_state"]["hunger"] == pytest.approx(0.9)
    assert body["care_state"]["energy"] == pytest.approx(1.0)
    assert body["care_state"]["morale"] == pytest.approx(0.8)
    assert body["care_state"]["cleanliness"] == pytest.approx(1.0)

    care_state = await _care_state(companion.uuid)
    assert care_state.hunger == pytest.approx(0.9)
    assert care_state.energy == pytest.approx(1.0)
    assert care_state.morale == pytest.approx(0.8)
    assert care_state.cleanliness == pytest.approx(1.0)
    assert await _inventory_quantity(user.id, "care_kit") == 0

    ledger = await _ledger(user.id)
    assert ledger.dust_balance == STARTING_DUST + CARE_KIT_DUST


@pytest.mark.asyncio
async def test_use_item_rejected_when_companion_is_on_expedition(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id, current_state="on_expedition")
    await _grant_item(user.id, "sponge", 1)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/inventory/use",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "item_id": "sponge"},
        )

    assert response.status_code == 400, response.text
    assert response.json()["detail"] == "Companion is currently on an expedition"
    assert await _inventory_quantity(user.id, "sponge") == 1
    care_state = await _care_state(companion.uuid)
    assert care_state.cleanliness == pytest.approx(0.2)
    ledger = await _ledger(user.id)
    assert ledger.dust_balance == STARTING_DUST


@pytest.mark.asyncio
async def test_use_mined_material_is_rejected(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id)
    await _grant_item(user.id, "stone_chip", 3)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/inventory/use",
            headers=headers,
            json={"companion_uuid": str(companion.uuid), "item_id": "stone_chip"},
        )

    assert response.status_code == 400, response.text
    assert await _inventory_quantity(user.id, "stone_chip") == 3
    ledger = await _ledger(user.id)
    assert ledger.dust_balance == STARTING_DUST


@pytest.mark.asyncio
async def test_forced_commit_error_rolls_back_item_and_dust(schema_ready, monkeypatch):
    user = await _create_user()
    companion = await _create_companion(user.id, cleanliness=0.1)
    await _grant_item(user.id, "sponge", 1)
    headers = await _auth_headers(user.id)

    async def exploding_commit(self):
        raise RuntimeError("forced commit failure")

    monkeypatch.setattr(AsyncSession, "commit", exploding_commit)

    transport = ASGITransport(app=app)
    with pytest.raises(RuntimeError, match="forced commit failure"):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            await client.post(
                "/api/inventory/use",
                headers=headers,
                json={"companion_uuid": str(companion.uuid), "item_id": "sponge"},
            )

    assert await _inventory_quantity(user.id, "sponge") == 1
    care_state = await _care_state(companion.uuid)
    assert care_state.cleanliness == pytest.approx(0.1)
    ledger = await _ledger(user.id)
    assert ledger.dust_balance == STARTING_DUST
    assert ledger.transaction_log == []
