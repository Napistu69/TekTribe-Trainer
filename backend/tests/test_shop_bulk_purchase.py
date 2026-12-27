"""Bulk shop purchases for items, incubators, and eggs."""
from uuid import uuid4

import pytest
import redis.asyncio as redis
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.main import app
from app.models import Base, CurrencyLedger, Egg, InventoryItem, User, UserIncubator
from app.services import session_service

MEAT_COST = 15
EMBER_COST = 75
AETHERIC_COST = 60
COMMON_EGG_COST = 50


async def _ensure_schema() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def _create_user(*, dust=0, shard=0, cuboid=0) -> User:
    async with AsyncSessionLocal() as session:
        user = User(
            email=f"bulk_{uuid4().hex[:10]}@tektribe.test",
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
    token = f"bulk-token-{uuid4().hex}"
    await session_service.create_session(user_id, token)
    return {"Authorization": f"Bearer {token}"}


def _client() -> AsyncClient:
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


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


async def _owned_count(user_id: str, incubator_type: str) -> int:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(UserIncubator).where(
                UserIncubator.user_id == user_id,
                UserIncubator.incubator_type == incubator_type,
            )
        )
        return len(result.scalars().all())


async def _shop_egg_count(user_id: str) -> int:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(Egg).where(Egg.user_id == user_id, Egg.source == "shop")
        )
        return len(result.scalars().all())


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
async def test_bulk_item_purchase_grants_quantity_and_deducts_total(schema_ready):
    quantity = 5
    starting_dust = MEAT_COST * (quantity + 1) + 10
    user = await _create_user(dust=starting_dust)
    headers = await _auth_headers(user.id)

    async with _client() as client:
        omitted = await client.post(
            "/api/inventory/purchase",
            headers=headers,
            json={"item_id": "meat"},
        )
        bulk = await client.post(
            "/api/inventory/purchase",
            headers=headers,
            json={"item_id": "meat", "quantity": quantity},
        )

    assert omitted.status_code == 200, omitted.text
    assert omitted.json()["quantity"] == 1
    assert omitted.json()["total_cost"] == MEAT_COST
    assert bulk.status_code == 200, bulk.text
    assert bulk.json()["quantity"] == quantity
    assert bulk.json()["total_cost"] == MEAT_COST * quantity
    assert await _inventory_quantity(user.id, "meat") == quantity + 1

    ledger = await _ledger(user.id)
    assert ledger.dust_balance == starting_dust - MEAT_COST * (quantity + 1)


@pytest.mark.asyncio
async def test_bulk_item_purchase_rejects_insufficient_dust(schema_ready):
    starting_dust = MEAT_COST * 3
    user = await _create_user(dust=starting_dust)
    headers = await _auth_headers(user.id)

    async with _client() as client:
        response = await client.post(
            "/api/inventory/purchase",
            headers=headers,
            json={"item_id": "meat", "quantity": 5},
        )

    assert response.status_code == 402
    assert response.json()["detail"] == "Insufficient dust"
    assert await _inventory_quantity(user.id, "meat") == 0
    ledger = await _ledger(user.id)
    assert ledger.dust_balance == starting_dust


@pytest.mark.asyncio
async def test_bulk_incubator_purchase_and_aetheric_cap(schema_ready):
    user = await _create_user(dust=EMBER_COST * 6, cuboid=AETHERIC_COST * 3)
    headers = await _auth_headers(user.id)

    async with _client() as client:
        bulk_ember = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "ember_pod", "quantity": 5},
        )
        first_pair = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "aetheric_permanent", "quantity": 2},
        )
        over_cap = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "aetheric_permanent", "quantity": 1},
        )
        single = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "ember_pod"},
        )

    assert bulk_ember.status_code == 200, bulk_ember.text
    assert bulk_ember.json()["quantity"] == 5
    assert len(bulk_ember.json()["incubators"]) == 5
    assert first_pair.status_code == 200, first_pair.text
    assert first_pair.json()["quantity"] == 2
    assert over_cap.status_code == 400, over_cap.text
    assert "cap" in over_cap.json()["detail"].lower()
    assert single.status_code == 200, single.text
    assert "uses_remaining" in single.json()
    assert "quantity" not in single.json()

    assert await _owned_count(user.id, "ember_pod") == 6
    assert await _owned_count(user.id, "aetheric_permanent") == 2

    ledger = await _ledger(user.id)
    assert ledger.dust_balance == 0
    assert ledger.cuboid_balance == AETHERIC_COST


@pytest.mark.asyncio
async def test_bulk_incubator_purchase_rejects_insufficient_currency(schema_ready):
    user = await _create_user(dust=EMBER_COST * 2)
    headers = await _auth_headers(user.id)

    async with _client() as client:
        response = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "ember_pod", "quantity": 5},
        )

    assert response.status_code == 402
    assert await _owned_count(user.id, "ember_pod") == 0
    ledger = await _ledger(user.id)
    assert ledger.dust_balance == EMBER_COST * 2


@pytest.mark.asyncio
async def test_aetheric_bulk_over_remaining_cap_is_rejected(schema_ready):
    user = await _create_user(cuboid=AETHERIC_COST * 3)
    headers = await _auth_headers(user.id)

    async with _client() as client:
        first = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "aetheric_permanent"},
        )
        over = await client.post(
            "/api/incubators/purchase",
            headers=headers,
            json={"incubator_type": "aetheric_permanent", "quantity": 2},
        )

    assert first.status_code == 200, first.text
    assert over.status_code == 400, over.text
    assert await _owned_count(user.id, "aetheric_permanent") == 1
    ledger = await _ledger(user.id)
    assert ledger.cuboid_balance == AETHERIC_COST * 2


@pytest.mark.asyncio
async def test_bulk_egg_purchase_respects_daily_stock(schema_ready, monkeypatch):
    monkeypatch.setattr("app.services.egg_shop_service.secrets.randbelow", lambda _n: 99)
    user = await _create_user(shard=COMMON_EGG_COST * 6)
    headers = await _auth_headers(user.id)

    async with _client() as client:
        bulk = await client.post(
            "/api/shop/eggs/purchase",
            headers=headers,
            json={"rarity": "common", "quantity": 5},
        )
        leftover = await client.post(
            "/api/shop/eggs/purchase",
            headers=headers,
            json={"rarity": "common", "quantity": 1},
        )
        offerings = await client.get("/api/shop/eggs", headers=headers)

    assert bulk.status_code == 200, bulk.text
    assert bulk.json()["quantity"] == 5
    assert len(bulk.json()["eggs"]) == 5
    assert leftover.status_code in (400, 402)
    assert await _shop_egg_count(user.id) == 5
    common = next(row for row in offerings.json()["offerings"] if row["rarity"] == "common")
    assert common["remaining_stock"] == 0
    ledger = await _ledger(user.id)
    assert ledger.shard_balance == COMMON_EGG_COST
