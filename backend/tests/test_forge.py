"""Forge options, two-way refining rates, ledger persistence, and auth."""
from uuid import uuid4

import pytest
import redis.asyncio as redis
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.main import app
from app.models import Base, CurrencyLedger, InventoryItem, User
from app.services import forge_service, session_service


EXPECTED_OPTIONS = [
    {
        "id": "dust_to_shard",
        "direction": "up",
        "label": "Dust → Shard",
        "input_currency": "dust",
        "input_amount": 100,
        "output_currency": "shard",
        "output_amount": 10,
    },
    {
        "id": "shard_to_dust",
        "direction": "down",
        "label": "Shard → Dust",
        "input_currency": "shard",
        "input_amount": 10,
        "output_currency": "dust",
        "output_amount": 100,
    },
    {
        "id": "shard_to_cuboid",
        "direction": "up",
        "label": "Shards → Tek",
        "input_currency": "shard",
        "input_amount": 100,
        "output_currency": "cuboid",
        "output_amount": 10,
    },
    {
        "id": "cuboid_to_shard",
        "direction": "down",
        "label": "Tek → Shards",
        "input_currency": "cuboid",
        "input_amount": 10,
        "output_currency": "shard",
        "output_amount": 100,
    },
]


async def _ensure_schema() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def _create_user(
    *,
    with_ledger: bool = True,
    dust: int = 0,
    shard: int = 0,
    cuboid: int = 0,
    ele: int = 0,
) -> User:
    async with AsyncSessionLocal() as session:
        user = User(
            email=f"forge_{uuid4().hex[:10]}@tektribe.test",
            passport_id=f"passport_{uuid4().hex[:10]}",
        )
        session.add(user)
        await session.flush()
        if with_ledger:
            session.add(
                CurrencyLedger(
                    user_id=user.id,
                    dust_balance=dust,
                    shard_balance=shard,
                    cuboid_balance=cuboid,
                    ele_balance=ele,
                    transaction_log=[],
                )
            )
        await session.commit()
        await session.refresh(user)
        return user


async def _auth_headers(user_id: str) -> dict[str, str]:
    token = f"forge-token-{uuid4().hex}"
    await session_service.create_session(user_id, token)
    return {"Authorization": f"Bearer {token}"}


async def _ledger(user_id: str) -> CurrencyLedger | None:
    """Re-read the ledger in a fresh session so JSONB persistence is proven."""
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(CurrencyLedger).where(CurrencyLedger.user_id == user_id)
        )
        return result.scalar_one_or_none()


def _balances(ledger: CurrencyLedger) -> dict[str, int]:
    return {
        "dust": ledger.dust_balance,
        "shard": ledger.shard_balance,
        "cuboid": ledger.cuboid_balance,
        "ele": ledger.ele_balance,
    }


@pytest.fixture
async def schema_ready():
    await _ensure_schema()
    session_service.redis_pool = redis.ConnectionPool.from_url(
        settings.redis_url,
        decode_responses=True,
    )
    yield
    await session_service.redis_pool.disconnect()


async def _client():
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


@pytest.mark.asyncio
async def test_forge_options_return_four_active_rates_without_ele(schema_ready):
    async with await _client() as client:
        response = await client.get("/api/forge/options")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body == EXPECTED_OPTIONS
    assert len(body) == 4
    assert all(item["id"] != "cuboid_to_ele" for item in body)
    assert all(item["input_currency"] != "ele" and item["output_currency"] != "ele" for item in body)
    assert (body[0]["input_amount"], body[0]["output_amount"]) == (100, 10)
    assert body[0]["input_currency"] == "dust" and body[0]["output_currency"] == "shard"
    assert (body[1]["input_amount"], body[1]["output_amount"]) == (10, 100)
    assert body[1]["input_currency"] == "shard" and body[1]["output_currency"] == "dust"
    assert (body[2]["input_amount"], body[2]["output_amount"]) == (100, 10)
    assert body[2]["input_currency"] == "shard" and body[2]["output_currency"] == "cuboid"
    assert body[2]["label"] == "Shards → Tek"
    assert (body[3]["input_amount"], body[3]["output_amount"]) == (10, 100)
    assert body[3]["input_currency"] == "cuboid" and body[3]["output_currency"] == "shard"
    assert body[3]["label"] == "Tek → Shards"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("refinement_type", "times", "start", "expected", "entry_type"),
    [
        (
            "dust_to_shard",
            1,
            {"dust": 100, "shard": 0, "cuboid": 0, "ele": 0},
            {"dust": 0, "shard": 10, "cuboid": 0, "ele": 0},
            "refine",
        ),
        (
            "dust_to_shard",
            3,
            {"dust": 350, "shard": 1, "cuboid": 0, "ele": 0},
            {"dust": 50, "shard": 31, "cuboid": 0, "ele": 0},
            "refine",
        ),
        (
            "shard_to_dust",
            1,
            {"dust": 5, "shard": 10, "cuboid": 0, "ele": 0},
            {"dust": 105, "shard": 0, "cuboid": 0, "ele": 0},
            "unrefine",
        ),
        (
            "shard_to_dust",
            2,
            {"dust": 0, "shard": 25, "cuboid": 0, "ele": 0},
            {"dust": 200, "shard": 5, "cuboid": 0, "ele": 0},
            "unrefine",
        ),
        (
            "shard_to_cuboid",
            1,
            {"dust": 0, "shard": 100, "cuboid": 0, "ele": 0},
            {"dust": 0, "shard": 0, "cuboid": 10, "ele": 0},
            "refine",
        ),
        (
            "shard_to_cuboid",
            2,
            {"dust": 0, "shard": 250, "cuboid": 1, "ele": 0},
            {"dust": 0, "shard": 50, "cuboid": 21, "ele": 0},
            "refine",
        ),
        (
            "cuboid_to_shard",
            1,
            {"dust": 0, "shard": 0, "cuboid": 10, "ele": 0},
            {"dust": 0, "shard": 100, "cuboid": 0, "ele": 0},
            "unrefine",
        ),
        (
            "cuboid_to_shard",
            4,
            {"dust": 0, "shard": 3, "cuboid": 40, "ele": 0},
            {"dust": 0, "shard": 403, "cuboid": 0, "ele": 0},
            "unrefine",
        ),
    ],
)
async def test_refine_updates_balances_and_persists_transaction_log(
    schema_ready,
    refinement_type,
    times,
    start,
    expected,
    entry_type,
):
    user = await _create_user(**start)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.post(
            "/api/forge/refine",
            headers=headers,
            json={"refinement_type": refinement_type, "times": times},
        )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["success"] is True
    assert body["refinement_type"] == refinement_type
    assert body["times"] == times
    assert body["new_balances"] == expected

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert _balances(ledger) == expected
    assert isinstance(ledger.transaction_log, list)
    assert len(ledger.transaction_log) == 1
    entry = ledger.transaction_log[0]
    option = next(item for item in EXPECTED_OPTIONS if item["id"] == refinement_type)
    assert entry["type"] == entry_type
    assert entry["refinement_type"] == refinement_type
    assert entry["input_currency"] == option["input_currency"]
    assert entry["input_amount"] == option["input_amount"] * times
    assert entry["output_currency"] == option["output_currency"]
    assert entry["output_amount"] == option["output_amount"] * times
    assert entry["times"] == times
    assert entry["timestamp"]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("refinement_type", "times"),
    [
        ("dust_to_shard", 1),
        ("dust_to_shard", 2),
        ("shard_to_dust", 1),
        ("shard_to_cuboid", 1),
        ("cuboid_to_shard", 3),
    ],
)
async def test_insufficient_balance_does_not_mutate_ledger(
    schema_ready,
    refinement_type,
    times,
):
    start = {"dust": 99, "shard": 9, "cuboid": 9, "ele": 4}
    user = await _create_user(**start)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.post(
            "/api/forge/refine",
            headers=headers,
            json={"refinement_type": refinement_type, "times": times},
        )

    assert response.status_code == 400, response.text
    detail = response.json()["detail"]
    assert "Insufficient" in detail
    assert "cuboid" not in detail.lower()
    assert "$ELE" not in detail

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert _balances(ledger) == start
    assert ledger.transaction_log == []


@pytest.mark.asyncio
async def test_ele_conversion_is_disconnected_and_does_not_mutate_ledger(schema_ready):
    start = {"dust": 0, "shard": 0, "cuboid": 60, "ele": 2}
    user = await _create_user(**start)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.post(
            "/api/forge/refine",
            headers=headers,
            json={"refinement_type": "cuboid_to_ele", "times": 1},
        )

    assert response.status_code == 400, response.text
    assert response.json()["detail"] == "$ELE conversion is currently disconnected"

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert _balances(ledger) == start
    assert ledger.transaction_log == []


@pytest.mark.asyncio
async def test_missing_ledger_insufficient_refine_does_not_create_row(schema_ready):
    user = await _create_user(with_ledger=False)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.post(
            "/api/forge/refine",
            headers=headers,
            json={"refinement_type": "dust_to_shard", "times": 1},
        )

    assert response.status_code == 400, response.text
    assert await _ledger(user.id) is None


@pytest.mark.asyncio
async def test_refine_rejects_missing_or_invalid_authorization(schema_ready):
    user = await _create_user(dust=500, shard=50, cuboid=20, ele=1)
    payload = {"refinement_type": "dust_to_shard", "times": 1}

    async with await _client() as client:
        missing = await client.post("/api/forge/refine", json=payload)
        bare = await client.post(
            "/api/forge/refine",
            headers={"Authorization": "Bearer"},
            json=payload,
        )
        invalid = await client.post(
            "/api/forge/refine",
            headers={"Authorization": "Bearer not-a-real-session"},
            json=payload,
        )

    assert missing.status_code == 401, missing.text
    assert missing.json()["detail"] == "Missing or invalid authorization header"
    assert bare.status_code == 401, bare.text
    assert bare.json()["detail"] == "Missing or invalid authorization header"
    assert invalid.status_code == 401, invalid.text
    assert invalid.json()["detail"] == "Invalid or expired session"

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert _balances(ledger) == {"dust": 500, "shard": 50, "cuboid": 20, "ele": 1}
    assert ledger.transaction_log == []


async def _grant_items(user_id: str, items: dict[str, int]) -> None:
    async with AsyncSessionLocal() as session:
        for item_id, quantity in items.items():
            session.add(InventoryItem(user_id=user_id, item_id=item_id, quantity=quantity))
        await session.commit()


async def _quantities(user_id: str) -> dict[str, int]:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(InventoryItem).where(InventoryItem.user_id == user_id)
        )
        return {item.item_id: item.quantity for item in result.scalars().all()}


async def _redis_get(key: str) -> str | None:
    client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        return await client.get(key)
    finally:
        await client.aclose()


BLUEPRINT_IDS = [
    "tool_metal_pickaxe",
    "tool_tek_pickaxe",
    "gear_dodo_satchel",
    "gear_parasaur_collar",
    "gear_ankylo_harness",
]


@pytest.mark.asyncio
async def test_blueprints_require_auth_and_return_five_recipes(schema_ready):
    user = await _create_user(dust=20, shard=5)
    await _grant_items(user.id, {"stone_chip": 12, "copper_ore": 8})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        missing = await client.get("/api/forge/blueprints")
        response = await client.get("/api/forge/blueprints", headers=headers)

    assert missing.status_code == 401, missing.text
    assert response.status_code == 200, response.text
    body = response.json()
    assert [item["id"] for item in body["blueprints"]] == BLUEPRINT_IDS
    metal = body["blueprints"][0]
    assert metal["name"] == "Metal Pickaxe"
    assert metal["category"] == "pickaxe"
    assert metal["owned"] is False
    assert metal["can_craft"] is True
    owned_by_id = {ing["id"]: ing["owned"] for ing in metal["ingredients"]}
    assert owned_by_id["stone_chip"] == 12
    assert owned_by_id["copper_ore"] == 8
    assert owned_by_id["dust"] == 20
    assert body["balances"]["dust"] == 20
    tek = body["blueprints"][1]
    assert tek["can_craft"] is False


@pytest.mark.asyncio
async def test_craft_metal_pickaxe_deducts_and_equips(schema_ready):
    user = await _create_user(dust=20)
    await _grant_items(user.id, {"stone_chip": 12, "copper_ore": 8})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.post(
            "/api/forge/craft",
            headers=headers,
            json={"blueprint_id": "tool_metal_pickaxe"},
        )
        again = await client.post(
            "/api/forge/craft",
            headers=headers,
            json={"blueprint_id": "tool_metal_pickaxe"},
        )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["success"] is True
    assert body["blueprint_id"] == "tool_metal_pickaxe"
    assert body["item_id"] == "tool_metal_pickaxe"
    assert body["equipped_tool_tier"] == "metal"
    assert body["balances"]["dust"] == 5
    quantities = await _quantities(user.id)
    assert quantities["tool_metal_pickaxe"] == 1
    assert quantities.get("stone_chip", 0) == 0
    assert quantities.get("copper_ore", 0) == 0
    assert await _redis_get(forge_service.tool_tier_key(user.id)) == "metal"
    assert again.status_code == 409, again.text


@pytest.mark.asyncio
async def test_craft_tek_consumes_metal_but_keeps_metal_unlocked(schema_ready):
    user = await _create_user(dust=0, shard=25)
    await _grant_items(
        user.id,
        {
            "tool_metal_pickaxe": 1,
            "stonecrest_crystal": 10,
            "mycelial_geode": 6,
        },
    )
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        crafted = await client.post(
            "/api/forge/craft",
            headers=headers,
            json={"blueprint_id": "tool_tek_pickaxe"},
        )
        metal_again = await client.post(
            "/api/forge/craft",
            headers=headers,
            json={"blueprint_id": "tool_metal_pickaxe"},
        )
        blueprints = await client.get("/api/forge/blueprints", headers=headers)

    assert crafted.status_code == 200, crafted.text
    body = crafted.json()
    assert body["item_id"] == "tool_tek_pickaxe"
    assert body["equipped_tool_tier"] == "tek"
    assert body["balances"]["shard"] == 0
    quantities = await _quantities(user.id)
    assert quantities["tool_tek_pickaxe"] == 1
    assert quantities.get("tool_metal_pickaxe", 0) == 0
    assert metal_again.status_code == 409, metal_again.text
    metal = next(item for item in blueprints.json()["blueprints"] if item["id"] == "tool_metal_pickaxe")
    assert metal["owned"] is True
    assert metal["can_craft"] is False


@pytest.mark.asyncio
async def test_craft_rolls_back_when_materials_or_currency_are_short(schema_ready):
    user = await _create_user(dust=14)
    await _grant_items(user.id, {"stone_chip": 12, "copper_ore": 8})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        short_dust = await client.post(
            "/api/forge/craft",
            headers=headers,
            json={"blueprint_id": "tool_metal_pickaxe"},
        )

    assert short_dust.status_code == 400, short_dust.text
    ledger = await _ledger(user.id)
    assert ledger is not None
    assert ledger.dust_balance == 14
    quantities = await _quantities(user.id)
    assert quantities["stone_chip"] == 12
    assert quantities["copper_ore"] == 8
    assert "tool_metal_pickaxe" not in quantities

    user2 = await _create_user(dust=40)
    await _grant_items(user2.id, {"stone_chip": 4, "copper_ore": 8})
    headers2 = await _auth_headers(user2.id)
    async with await _client() as client:
        short_mats = await client.post(
            "/api/forge/craft",
            headers=headers2,
            json={"blueprint_id": "tool_metal_pickaxe"},
        )
    assert short_mats.status_code == 400, short_mats.text
    ledger2 = await _ledger(user2.id)
    assert ledger2 is not None
    assert ledger2.dust_balance == 40
    quantities2 = await _quantities(user2.id)
    assert quantities2["stone_chip"] == 4
    assert "tool_metal_pickaxe" not in quantities2


@pytest.mark.asyncio
async def test_craft_companion_gear_and_reject_unknown_or_unauth(schema_ready):
    user = await _create_user(dust=10)
    await _grant_items(user.id, {"stone_chip": 8, "copper_ore": 4})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        unauth = await client.post("/api/forge/craft", json={"blueprint_id": "gear_dodo_satchel"})
        unknown = await client.post(
            "/api/forge/craft",
            headers=headers,
            json={"blueprint_id": "tool_obsidian_pickaxe"},
        )
        crafted = await client.post(
            "/api/forge/craft",
            headers=headers,
            json={"blueprint_id": "gear_dodo_satchel"},
        )

    assert unauth.status_code == 401, unauth.text
    assert unknown.status_code == 404, unknown.text
    assert crafted.status_code == 200, crafted.text
    assert crafted.json()["item_id"] == "gear_dodo_satchel"
    quantities = await _quantities(user.id)
    assert quantities["gear_dodo_satchel"] == 1
    ledger = await _ledger(user.id)
    assert ledger is not None
    assert ledger.dust_balance == 0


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
async def test_craft_pickaxe_persists_equipped_tier_in_postgres(schema_ready):
    user = await _create_user(dust=20)
    await _grant_items(user.id, {"stone_chip": 12, "copper_ore": 8})
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        crafted = await client.post(
            "/api/forge/craft",
            headers=headers,
            json={"blueprint_id": "tool_metal_pickaxe"},
        )

    assert crafted.status_code == 200, crafted.text
    assert crafted.json()["equipped_tool_tier"] == "metal"
    assert await _equipped_tier(user.id) == "metal"
    assert await _redis_get(forge_service.tool_tier_key(user.id)) == "metal"

    await _redis_delete(forge_service.tool_tier_key(user.id))
    async with await _client() as client:
        blueprints = await client.get("/api/forge/blueprints", headers=headers)
    assert blueprints.status_code == 200, blueprints.text
    assert blueprints.json()["equipped_tool_tier"] == "metal"
