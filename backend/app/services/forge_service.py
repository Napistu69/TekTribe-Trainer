"""Forge service — two-way currency refinement and Phase 2 tool/gear crafting."""
from __future__ import annotations

import json
import os
from datetime import datetime, timezone

import redis.asyncio as redis
from sqlalchemy import select

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.models import CurrencyLedger, InventoryItem, User
from app.services.currency_service import _append_transaction, _new_ledger

BLUEPRINTS_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "forge_blueprints.json")
with open(BLUEPRINTS_PATH) as f:
    FORGE_BLUEPRINTS: list[dict] = json.load(f)["blueprints"]

BLUEPRINT_MAP = {item["id"]: item for item in FORGE_BLUEPRINTS}

CURRENCY_LEDGER_FIELD = {
    "dust": "dust",
    "shards": "shard",
    "shard": "shard",
}

GEAR_ITEM_IDS = (
    "gear_dodo_satchel",
    "gear_parasaur_collar",
    "gear_ankylo_harness",
)
PICKAXE_ITEM_IDS = ("tool_metal_pickaxe", "tool_tek_pickaxe")


class ForgeError(Exception):
    """Domain error mapped to an HTTP status by the forge router."""

    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail

# One source of truth for GET /forge/options and POST /forge/refine.
# Upward and downward rates are symmetrical. $ELE is disconnected until
# further notice: the cuboid_to_ele pair stays defined so it can be
# reconnected later, but it is omitted from advertised options and rejected
# if called directly.
ELE_CONVERSION_DISCONNECTED = "$ELE conversion is currently disconnected"

CURRENCY_DISPLAY_NAMES = {
    "dust": "Dust",
    "shard": "Shards",
    "cuboid": "Tek",
    "ele": "$ELE",
}

CONVERSIONS: list[dict] = [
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
    {
        "id": "cuboid_to_ele",
        "direction": "up",
        "label": "Tek → $ELE",
        "input_currency": "cuboid",
        "input_amount": 10,
        "output_currency": "ele",
        "output_amount": 1,
    },
]

_CONVERSIONS_BY_ID = {item["id"]: item for item in CONVERSIONS}


def _balance(ledger: CurrencyLedger, currency: str) -> int:
    return getattr(ledger, f"{currency}_balance") or 0


def _set_balance(ledger: CurrencyLedger, currency: str, amount: int) -> None:
    setattr(ledger, f"{currency}_balance", amount)


def _is_ele_conversion(conversion: dict) -> bool:
    return (
        conversion.get("id") == "cuboid_to_ele"
        or conversion.get("input_currency") == "ele"
        or conversion.get("output_currency") == "ele"
    )


def _currency_display_name(currency: str) -> str:
    return CURRENCY_DISPLAY_NAMES.get(currency, currency)


async def get_refinement_options() -> list[dict]:
    """Return active forge conversions with direction, label, and exact amounts."""
    return [dict(item) for item in CONVERSIONS if not _is_ele_conversion(item)]


async def refine_currency(
    user_id: str,
    refinement_type: str,
    times: int = 1,
) -> dict:
    """Convert currency up or down the forge in one locked ledger transaction.

    A missing ledger is created at zero inside the transaction, matching
    currency_service helpers. The row is locked with SELECT … FOR UPDATE.
    The transaction log is replaced (not mutated in place) and flagged so the
    JSONB write persists. Insufficient funds roll back with no balance change.
    """
    conversion = _CONVERSIONS_BY_ID.get(refinement_type)
    if conversion is None:
        return {"success": False, "error": "Invalid refinement type"}

    if _is_ele_conversion(conversion):
        return {"success": False, "error": ELE_CONVERSION_DISCONNECTED}

    if times < 1 or times > 100:
        return {"success": False, "error": "Times must be between 1 and 100"}

    input_currency = conversion["input_currency"]
    output_currency = conversion["output_currency"]
    total_input = conversion["input_amount"] * times
    total_output = conversion["output_amount"] * times
    entry_type = "unrefine" if conversion["direction"] == "down" else "refine"

    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(CurrencyLedger)
            .where(CurrencyLedger.user_id == user_id)
            .with_for_update()
        )
        ledger = result.scalar_one_or_none()
        if ledger is None:
            ledger = _new_ledger(user_id)
            session.add(ledger)
            await session.flush()

        current_balance = _balance(ledger, input_currency)
        if current_balance < total_input:
            await session.rollback()
            return {
                "success": False,
                "error": (
                    f"Insufficient {_currency_display_name(input_currency)}. "
                    f"Need {total_input}, have {current_balance}"
                ),
                "current_balance": current_balance,
                "required": total_input,
            }

        _set_balance(ledger, input_currency, current_balance - total_input)
        _set_balance(
            ledger,
            output_currency,
            _balance(ledger, output_currency) + total_output,
        )
        ledger.updated_at = datetime.now(timezone.utc)
        _append_transaction(ledger, {
            "type": entry_type,
            "refinement_type": refinement_type,
            "direction": conversion["direction"],
            "input_currency": input_currency,
            "input_amount": total_input,
            "output_currency": output_currency,
            "output_amount": total_output,
            "times": times,
            "timestamp": str(datetime.now(timezone.utc)),
        })
        await session.commit()

        return {
            "success": True,
            "refinement_type": refinement_type,
            "input_currency": input_currency,
            "input_amount": total_input,
            "output_currency": output_currency,
            "output_amount": total_output,
            "times": times,
            "new_balances": {
                "dust": ledger.dust_balance,
                "shard": ledger.shard_balance,
                "cuboid": ledger.cuboid_balance,
                "ele": ledger.ele_balance,
            },
        }


def tool_tier_key(user_id: str) -> str:
    return f"world:tool:{user_id}"


def _ledger_currency(currency_id: str) -> str:
    mapped = CURRENCY_LEDGER_FIELD.get(currency_id)
    if mapped is None:
        raise ForgeError(400, f"Unknown currency {currency_id}")
    return mapped


def _balances_payload(ledger: CurrencyLedger | None) -> dict[str, int]:
    if ledger is None:
        return {"dust": 0, "shard": 0, "cuboid": 0, "ele": 0}
    return {
        "dust": int(ledger.dust_balance or 0),
        "shard": int(ledger.shard_balance or 0),
        "cuboid": int(ledger.cuboid_balance or 0),
        "ele": int(ledger.ele_balance or 0),
    }


def unlocked_tool_tiers(owned: dict[str, int]) -> set[str]:
    unlocked = {"stone"}
    if owned.get("tool_metal_pickaxe", 0) > 0 or owned.get("tool_tek_pickaxe", 0) > 0:
        unlocked.add("metal")
    if owned.get("tool_tek_pickaxe", 0) > 0:
        unlocked.add("tek")
    return unlocked


def highest_unlocked_tier(owned: dict[str, int]) -> str:
    unlocked = unlocked_tool_tiers(owned)
    if "tek" in unlocked:
        return "tek"
    if "metal" in unlocked:
        return "metal"
    return "stone"


def blueprint_owned(blueprint: dict, owned: dict[str, int]) -> bool:
    item_id = blueprint["item_id"]
    if owned.get(item_id, 0) > 0:
        return True
    if blueprint["id"] == "tool_metal_pickaxe" and owned.get("tool_tek_pickaxe", 0) > 0:
        return True
    return False


async def _inventory_quantities(session, user_id: str) -> dict[str, int]:
    result = await session.execute(
        select(InventoryItem).where(InventoryItem.user_id == user_id)
    )
    return {row.item_id: int(row.quantity or 0) for row in result.scalars().all()}


async def _postgres_tool_tier(user_id: str, session=None) -> str | None:
    if session is not None:
        user = await session.get(User, user_id)
        stored = getattr(user, "equipped_tool_tier", None) if user is not None else None
    else:
        async with AsyncSessionLocal() as owned_session:
            user = await owned_session.get(User, user_id)
            stored = getattr(user, "equipped_tool_tier", None) if user is not None else None
    if isinstance(stored, str) and stored in {"stone", "metal", "tek"}:
        return stored
    return None


async def _redis_tool_tier(user_id: str) -> str | None:
    client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        stored = await client.get(tool_tier_key(user_id))
    finally:
        await client.aclose()
    if isinstance(stored, str) and stored:
        return stored
    return None


async def resolve_equipped_tool_tier(
    user_id: str,
    owned: dict[str, int],
    session=None,
) -> str:
    """Read Postgres first, then Redis, then the best owned pickaxe."""
    unlocked = unlocked_tool_tiers(owned)
    fallback = highest_unlocked_tier(owned)
    postgres_tier = await _postgres_tool_tier(user_id, session)
    if postgres_tier in unlocked:
        return postgres_tier
    redis_tier = await _redis_tool_tier(user_id)
    if redis_tier in unlocked:
        return redis_tier
    return fallback


async def persist_equipped_tool_tier(
    user_id: str,
    tier: str,
    session=None,
) -> None:
    """Write the equipped pickaxe tier to Postgres and Redis."""
    async def _write(owned_session, *, commit: bool) -> None:
        user = await owned_session.get(User, user_id)
        if user is None:
            return
        user.equipped_tool_tier = tier
        if commit:
            await owned_session.commit()

    if session is not None:
        await _write(session, commit=True)
    else:
        async with AsyncSessionLocal() as owned_session:
            await _write(owned_session, commit=True)

    client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        await client.set(tool_tier_key(user_id), tier)
    finally:
        await client.aclose()


async def _equipped_tool_tier(user_id: str, owned: dict[str, int]) -> str:
    return await resolve_equipped_tool_tier(user_id, owned)


async def _set_equipped_tool_tier(user_id: str, tier: str) -> None:
    await persist_equipped_tool_tier(user_id, tier)


def _ingredient_owned(
    ingredient: dict,
    owned: dict[str, int],
    balances: dict[str, int],
) -> int:
    if ingredient["type"] == "currency":
        return int(balances.get(_ledger_currency(ingredient["id"]), 0))
    return int(owned.get(ingredient["id"], 0))


async def get_blueprints(user_id: str) -> dict:
    """Return all Phase 2 blueprints with live owned counts and craftability."""
    async with AsyncSessionLocal() as session:
        owned = await _inventory_quantities(session, user_id)
        ledger = await session.get(CurrencyLedger, user_id)
        balances = _balances_payload(ledger)
        equipped_tier = await resolve_equipped_tool_tier(user_id, owned, session)

    blueprints = []
    for blueprint in FORGE_BLUEPRINTS:
        ingredients = []
        can_afford = True
        for ingredient in blueprint["ingredients"]:
            have = _ingredient_owned(ingredient, owned, balances)
            ingredients.append({
                "type": ingredient["type"],
                "id": ingredient["id"],
                "name": ingredient["name"],
                "required": ingredient["required"],
                "owned": have,
            })
            if have < ingredient["required"]:
                can_afford = False
        owned_flag = blueprint_owned(blueprint, owned)
        blueprints.append({
            "id": blueprint["id"],
            "name": blueprint["name"],
            "category": blueprint["category"],
            "description": blueprint["description"],
            "effect_summary": blueprint["effect_summary"],
            "ingredients": ingredients,
            "owned": owned_flag,
            "can_craft": (not owned_flag) and can_afford,
            **({"tier": blueprint["tier"]} if "tier" in blueprint else {}),
            **({"species": blueprint["species"]} if "species" in blueprint else {}),
        })

    return {
        "blueprints": blueprints,
        "balances": balances,
        "equipped_tool_tier": equipped_tier,
    }


async def craft_blueprint(user_id: str, blueprint_id: str) -> dict:
    """Atomically consume ingredients and grant a unique crafted item."""
    blueprint = BLUEPRINT_MAP.get(blueprint_id)
    if blueprint is None:
        raise ForgeError(404, "Unknown blueprint")

    equipped_tier = "stone"
    deltas: list[dict] = []
    balances = {"dust": 0, "shard": 0, "cuboid": 0, "ele": 0}

    async with AsyncSessionLocal() as session:
        async with session.begin():
            owned_rows = await session.execute(
                select(InventoryItem)
                .where(InventoryItem.user_id == user_id)
                .with_for_update()
            )
            rows = {row.item_id: row for row in owned_rows.scalars().all()}
            owned = {item_id: int(row.quantity or 0) for item_id, row in rows.items()}

            if blueprint_owned(blueprint, owned):
                raise ForgeError(409, "Already crafted")

            ledger_result = await session.execute(
                select(CurrencyLedger)
                .where(CurrencyLedger.user_id == user_id)
                .with_for_update()
            )
            ledger = ledger_result.scalar_one_or_none()
            balances = _balances_payload(ledger)

            now = datetime.now(timezone.utc)
            for ingredient in blueprint["ingredients"]:
                required = int(ingredient["required"])
                if ingredient["type"] == "currency":
                    currency = _ledger_currency(ingredient["id"])
                    have = int(balances.get(currency, 0))
                    if ledger is None or have < required:
                        raise ForgeError(
                            400,
                            f"Insufficient {ingredient['name']}. Need {required}, have {have}",
                        )
                    setattr(ledger, f"{currency}_balance", have - required)
                    ledger.updated_at = now
                    _append_transaction(ledger, {
                        "type": "spend",
                        "currency": currency,
                        "amount": required,
                        "sink": f"forge_craft:{blueprint_id}",
                        "timestamp": str(now),
                    })
                    balances[currency] = have - required
                    deltas.append({
                        "item_id": ingredient["id"],
                        "quantity_delta": -required,
                        "type": "currency",
                    })
                    continue

                row = rows.get(ingredient["id"])
                have = int(row.quantity or 0) if row is not None else 0
                if have < required:
                    raise ForgeError(
                        400,
                        f"Insufficient {ingredient['name']}. Need {required}, have {have}",
                    )
                row.quantity = have - required
                row.updated_at = now
                owned[ingredient["id"]] = have - required
                deltas.append({
                    "item_id": ingredient["id"],
                    "quantity_delta": -required,
                    "type": ingredient["type"],
                })

            crafted = rows.get(blueprint["item_id"])
            if crafted is None:
                crafted = InventoryItem(
                    user_id=user_id,
                    item_id=blueprint["item_id"],
                    quantity=1,
                    updated_at=now,
                )
                session.add(crafted)
            else:
                crafted.quantity = 1
                crafted.updated_at = now
            owned[blueprint["item_id"]] = 1
            deltas.append({
                "item_id": blueprint["item_id"],
                "quantity_delta": 1,
                "type": "item",
            })
            balances = _balances_payload(ledger)
            equipped_tier = highest_unlocked_tier(owned)
            if blueprint.get("category") == "pickaxe" and blueprint.get("tier"):
                equipped_tier = blueprint["tier"]
                user = await session.get(User, user_id)
                if user is not None:
                    user.equipped_tool_tier = equipped_tier

        # session.begin() commits here.

    if blueprint.get("category") == "pickaxe" and blueprint.get("tier"):
        equipped_tier = blueprint["tier"]
        client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
        try:
            await client.set(tool_tier_key(user_id), equipped_tier)
        finally:
            await client.aclose()
    else:
        equipped_tier = await _equipped_tool_tier(user_id, owned)

    return {
        "success": True,
        "blueprint_id": blueprint_id,
        "item_id": blueprint["item_id"],
        "equipped_tool_tier": equipped_tier,
        "balances": balances,
        "inventory_deltas": deltas,
    }
