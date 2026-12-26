"""Inventory list routes and atomic shop purchases.

GET /api/inventory must answer 200 without FastAPI's slash redirect.
A purchase deducts Dust and grants the item in one transaction.
"""
from uuid import uuid4

import pytest
import redis.asyncio as redis
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.main import app
from app.models import Base, CurrencyLedger, InventoryItem, User
from app.services import session_service


MEAT_COST = 15
BERRIES_COST = 15


async def _ensure_schema() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def _create_user(dust: int) -> User:
    async with AsyncSessionLocal() as session:
        user = User(
            email=f"inv_{uuid4().hex[:10]}@tektribe.test",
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


async def _auth_headers(user_id: str) -> dict[str, str]:
    token = f"inv-token-{uuid4().hex}"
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


@pytest.fixture
async def schema_ready():
    await _ensure_schema()
    # session_service keeps a process-global Redis pool. Recreate it on this
    # test's event loop so later tests do not reuse connections from a closed loop.
    session_service.redis_pool = redis.ConnectionPool.from_url(
        settings.redis_url,
        decode_responses=True,
    )
    yield
    await session_service.redis_pool.disconnect()


@pytest.mark.asyncio
async def test_inventory_get_without_trailing_slash_returns_purchased_items(schema_ready):
    user = await _create_user(dust=MEAT_COST)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(
        transport=transport,
        base_url="http://test",
        follow_redirects=False,
    ) as client:
        purchased = await client.post(
            "/api/inventory/purchase",
            headers=headers,
            json={"item_id": "meat", "quantity": 1},
        )
        assert purchased.status_code == 200, purchased.text

        response = await client.get("/api/inventory", headers=headers)

    assert response.status_code == 200, response.text
    assert response.status_code != 307
    body = response.json()
    assert body["items"] == [
        {
            "item_id": "meat",
            "quantity": 1,
            "name": "Meat",
            "description": "Carnivore feed. Restores 40% hunger",
            "category": "feed",
        }
    ]


@pytest.mark.asyncio
async def test_inventory_get_with_trailing_slash_returns_purchased_items(schema_ready):
    user = await _create_user(dust=BERRIES_COST)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(
        transport=transport,
        base_url="http://test",
        follow_redirects=False,
    ) as client:
        purchased = await client.post(
            "/api/inventory/purchase",
            headers=headers,
            json={"item_id": "berries", "quantity": 1},
        )
        assert purchased.status_code == 200, purchased.text

        response = await client.get("/api/inventory/", headers=headers)

    assert response.status_code == 200, response.text
    assert response.status_code != 307
    items = response.json()["items"]
    assert len(items) == 1
    assert items[0]["item_id"] == "berries"
    assert items[0]["quantity"] == 1
    assert items[0]["name"] == "Berries"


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


@pytest.mark.asyncio
async def test_shop_and_inventory_omit_deprecated_clean_and_care_kit(schema_ready):
    user = await _create_user(dust=200)
    headers = await _auth_headers(user.id)
    await _grant_item(user.id, "sponge", 3)
    await _grant_item(user.id, "care_kit", 2)
    await _grant_item(user.id, "meat", 1)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        shop = await client.get("/api/economy/shop")
        inventory = await client.get("/api/inventory", headers=headers)
        sponge_buy = await client.post(
            "/api/inventory/purchase",
            headers=headers,
            json={"item_id": "sponge", "quantity": 1},
        )
        care_kit_buy = await client.post(
            "/api/inventory/purchase",
            headers=headers,
            json={"item_id": "care_kit", "quantity": 1},
        )

    assert shop.status_code == 200, shop.text
    shop_ids = {item["item_id"] for item in shop.json()}
    assert "sponge" not in shop_ids
    assert "care_kit" not in shop_ids
    assert {"meat", "jerky", "berries", "crops", "imprint_elixir"} <= shop_ids

    assert inventory.status_code == 200, inventory.text
    inventory_ids = {item["item_id"] for item in inventory.json()["items"]}
    assert inventory_ids == {"meat"}
    assert await _inventory_quantity(user.id, "sponge") == 3
    assert await _inventory_quantity(user.id, "care_kit") == 2

    assert sponge_buy.status_code == 402, sponge_buy.text
    assert care_kit_buy.status_code == 402, care_kit_buy.text
    assert await _inventory_quantity(user.id, "sponge") == 3
    assert await _inventory_quantity(user.id, "care_kit") == 2


@pytest.mark.asyncio
async def test_repeat_purchase_deducts_dust_logs_history_and_increments_quantity(schema_ready):
    starting_dust = MEAT_COST * 2 + 5
    user = await _create_user(dust=starting_dust)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        first = await client.post(
            "/api/inventory/purchase",
            headers=headers,
            json={"item_id": "meat", "quantity": 1},
        )
        second = await client.post(
            "/api/inventory/purchase",
            headers=headers,
            json={"item_id": "meat", "quantity": 1},
        )

    assert first.status_code == 200, first.text
    assert second.status_code == 200, second.text
    assert first.json()["total_cost"] == MEAT_COST
    assert second.json()["success"] is True

    assert await _inventory_quantity(user.id, "meat") == 2

    ledger = await _ledger(user.id)
    assert ledger.dust_balance == starting_dust - (MEAT_COST * 2)
    purchases = [
        entry
        for entry in (ledger.transaction_log or [])
        if entry.get("sink") == "shop_purchase_meat"
    ]
    assert len(purchases) == 2
    assert all(entry["type"] == "spend" for entry in purchases)
    assert all(entry["currency"] == "dust" for entry in purchases)
    assert all(entry["amount"] == MEAT_COST for entry in purchases)


@pytest.mark.asyncio
async def test_insufficient_dust_does_not_grant_item_or_change_balance(schema_ready):
    starting_dust = MEAT_COST - 1
    user = await _create_user(dust=starting_dust)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/inventory/purchase",
            headers=headers,
            json={"item_id": "meat", "quantity": 1},
        )

    assert response.status_code == 402
    assert response.json()["detail"] == "Insufficient dust"
    assert await _inventory_quantity(user.id, "meat") == 0

    ledger = await _ledger(user.id)
    assert ledger.dust_balance == starting_dust
    assert ledger.transaction_log == []


@pytest.mark.asyncio
async def test_inventory_upsert_failure_does_not_keep_dust_charge(schema_ready, monkeypatch):
    starting_dust = MEAT_COST * 2
    user = await _create_user(dust=starting_dust)
    headers = await _auth_headers(user.id)
    real_add = AsyncSession.add

    def exploding_add(self, instance, _warn=True):
        if isinstance(instance, InventoryItem):
            raise RuntimeError("inventory upsert failed")
        return real_add(self, instance, _warn)

    monkeypatch.setattr(AsyncSession, "add", exploding_add)

    transport = ASGITransport(app=app)
    with pytest.raises(RuntimeError, match="inventory upsert failed"):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            await client.post(
                "/api/inventory/purchase",
                headers=headers,
                json={"item_id": "meat", "quantity": 1},
            )

    assert await _inventory_quantity(user.id, "meat") == 0
    ledger = await _ledger(user.id)
    assert ledger.dust_balance == starting_dust
    assert ledger.transaction_log == []
