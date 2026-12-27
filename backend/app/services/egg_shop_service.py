"""Egg shop service — handles egg purchases by rarity tier."""
import json
import secrets
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Egg

# Load roster data
ROSTER_PATH = Path(__file__).parent.parent / "data" / "roster_v0_2.json"
with open(ROSTER_PATH) as f:
    ROSTER = json.load(f)

CREATURES = ROSTER["creatures"]
RARITY_ORDER = ["common", "uncommon", "rare", "epic", "legendary"]

# Egg shop pricing (shards)
EGG_SHOP_PRICING = {
    "common": 50,
    "uncommon": 150,
    "rare": 400,
    "epic": 750,
    "legendary": 1500,
}

# Daily stock per tier
EGG_SHOP_STOCK = {
    "common": 5,
    "uncommon": 3,
    "rare": 2,
    "epic": 1,
    "legendary": 1,
}

# 5% chance to upgrade to next tier
UPGRADE_CHANCE = 0.05


def get_egg_shop_offerings() -> list[dict]:
    """Get current egg shop offerings with pricing."""
    offerings = []
    for rarity in RARITY_ORDER:
        if rarity not in EGG_SHOP_PRICING:
            continue
        offerings.append({
            "rarity": rarity,
            "cost": EGG_SHOP_PRICING[rarity],
            "currency": "shard",
            "daily_stock": EGG_SHOP_STOCK.get(rarity, 0),
            "remaining_stock": EGG_SHOP_STOCK.get(rarity, 0),
            "upgrade_chance": UPGRADE_CHANCE if rarity != "legendary" else 0,
        })
    return offerings


async def _shop_eggs_bought_today(db: AsyncSession, user_id: str, rarity: str) -> int:
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    result = await db.execute(
        select(Egg).where(
            Egg.user_id == user_id,
            Egg.source == "shop",
            Egg.pulled_at >= today_start,
            Egg.rarity == rarity,
        )
    )
    return len(result.scalars().all())


async def get_egg_shop_offerings_for_user(db: AsyncSession, user_id: str) -> list[dict]:
    """Offerings with remaining daily stock for the signed-in player."""
    offerings = get_egg_shop_offerings()
    for offering in offerings:
        bought = await _shop_eggs_bought_today(db, user_id, offering["rarity"])
        offering["remaining_stock"] = max(0, int(offering["daily_stock"]) - bought)
    return offerings


def _roll_shop_egg(rarity: str) -> tuple[str, dict, bool]:
    actual_rarity = rarity
    roll = secrets.randbelow(100)
    if roll < int(UPGRADE_CHANCE * 100) and rarity != "legendary":
        rarity_idx = RARITY_ORDER.index(rarity)
        if rarity_idx < len(RARITY_ORDER) - 1:
            actual_rarity = RARITY_ORDER[rarity_idx + 1]

    tier_creatures = [c for c in CREATURES if c["rarity"] == actual_rarity]
    if not tier_creatures:
        tier_creatures = CREATURES
    selected = secrets.choice(tier_creatures)
    return actual_rarity, selected, actual_rarity != rarity


async def purchase_egg(
    db: AsyncSession,
    user_id: str,
    rarity: str,
    quantity: int = 1,
) -> dict:
    """Purchase one or more eggs by rarity tier.

    Companion rarity matches egg tier with 5% chance to upgrade to next tier.
    e.g. common egg → random common companion, 5% chance for uncommon.
    """
    from app.services.purchase_quantity import normalize_purchase_quantity

    try:
        quantity = normalize_purchase_quantity(quantity)
    except ValueError as exc:
        return {"success": False, "error": str(exc), "status_code": 400}

    if rarity not in EGG_SHOP_PRICING:
        return {"success": False, "error": "Invalid rarity tier"}

    cost = EGG_SHOP_PRICING[rarity]
    total_cost = cost * quantity

    from app.services.currency_service import spend_shards

    eggs_today = await _shop_eggs_bought_today(db, user_id, rarity)
    remaining = EGG_SHOP_STOCK.get(rarity, 0) - eggs_today
    if remaining <= 0:
        return {"success": False, "error": f"Daily stock for {rarity} eggs exhausted"}
    if quantity > remaining:
        return {
            "success": False,
            "error": f"Only {remaining} {rarity} egg{'s' if remaining != 1 else ''} remaining today",
            "status_code": 400,
        }

    success, _new_balance = await spend_shards(
        user_id, total_cost, f"egg_shop_{rarity}", session=db
    )
    if not success:
        return {"success": False, "error": "Insufficient shards"}

    purchased = []
    now = datetime.now(timezone.utc)
    try:
        for _ in range(quantity):
            actual_rarity, selected, upgraded = _roll_shop_egg(rarity)
            egg = Egg(
                user_id=user_id,
                species=selected["creature_id"],
                rarity=selected["rarity"],
                source="shop",
                pulled_at=now,
                hatched=False,
                temperature=0.5,
                stability=0.5,
            )
            db.add(egg)
            purchased.append((egg, selected, upgraded, actual_rarity))
        await db.commit()
        for egg, _selected, _upgraded, _actual in purchased:
            await db.refresh(egg)
    except Exception:
        await db.rollback()
        raise

    first_egg, first_selected, first_upgraded, _first_actual = purchased[0]
    result = {
        "success": True,
        "egg_uuid": str(first_egg.uuid),
        "species": first_selected["creature_id"],
        "rarity": first_selected["rarity"],
        "cost": cost,
        "upgraded": first_upgraded,
    }
    if quantity > 1:
        result["quantity"] = quantity
        result["total_cost"] = total_cost
        result["eggs"] = [
            {
                "egg_uuid": str(egg.uuid),
                "species": selected["creature_id"],
                "rarity": selected["rarity"],
                "upgraded": upgraded,
            }
            for egg, selected, upgraded, _actual in purchased
        ]
    return result
