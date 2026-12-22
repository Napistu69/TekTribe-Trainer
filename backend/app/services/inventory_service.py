"""Inventory service — handles item purchases and usage."""
import json
import os
from datetime import datetime, timezone
from math import floor
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal
from app.models import InventoryItem, Companion, CareState, Expedition

# Load shop items
SHOP_ITEMS_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "shop_items.json")
with open(SHOP_ITEMS_PATH) as f:
    SHOP_ITEMS = json.load(f)["shop_items"]

# Item lookup by ID. Shop items stay separate from mined materials so
# materials are never purchasable and cannot be consumed via /inventory/use.
ITEM_MAP = {item["item_id"]: item for item in SHOP_ITEMS}

MINING_MATERIALS_PATH = os.path.join(
    os.path.dirname(__file__), "..", "data", "mining_materials.json"
)
with open(MINING_MATERIALS_PATH) as f:
    MINING_MATERIALS = json.load(f)["materials"]

MATERIAL_MAP = {item["item_id"]: item for item in MINING_MATERIALS}

FORGE_BLUEPRINTS_PATH = os.path.join(
    os.path.dirname(__file__), "..", "data", "forge_blueprints.json"
)
with open(FORGE_BLUEPRINTS_PATH) as f:
    FORGE_BLUEPRINTS = json.load(f)["blueprints"]

FORGE_ITEM_MAP = {
    item["item_id"]: {
        "item_id": item["item_id"],
        "name": item["name"],
        "description": item.get("description", ""),
        "category": item.get("category", "tool"),
    }
    for item in FORGE_BLUEPRINTS
}
DISPLAY_MAP = {**ITEM_MAP, **MATERIAL_MAP, **FORGE_ITEM_MAP}

# Legacy expedition drops used an uncataloged imprint_boost id.
ITEM_ID_ALIASES = {"imprint_boost": "imprint_elixir"}
EXPEDITION_STATES = {"on_expedition", "expedition"}


def canonical_item_id(item_id: str) -> str:
    """Map legacy inventory ids onto cataloged shop items."""
    return ITEM_ID_ALIASES.get(item_id, item_id)


def _effect_is_supported(effect: dict) -> bool:
    """Return True when the item effect has a handler in use_item_on_companion."""
    action_type = effect.get("type", "")
    if action_type == "care" and effect.get("action") in ("feed", "clean"):
        return True
    return action_type in ("imprint_elixir", "care_all")

# Diet-compatible feed items
FEED_ITEMS = {
    "carnivore": ["meat", "jerky"],
    "herbivore": ["berries", "crops"],
    "omnivore": ["meat", "jerky", "berries", "crops"],
}

# Dust payout rate (30% of item cost)
DUST_PAYOUT_RATE = 0.3

# Free action dust rewards
FREE_IMPRINT_DUST = 5
FREE_REST_DUST = 1
FREE_IMPRINT_GAIN = 10
FREE_REST_ENERGY = 0.25

# Cooldowns (in hours)
IMPRINT_COOLDOWN_HOURS = 4
REST_COOLDOWN_HOURS = 6

# Maturation progress per action
MATURATION_PER_IMPRINT = 0.02
MATURATION_PER_REST = 0.01
MATURATION_PER_FEED = 0.01
MATURATION_PER_CLEAN = 0.01
MATURATION_PER_PREMIUM_FEED = 0.03


async def get_inventory(db: AsyncSession, user_id: str) -> list[dict]:
    """Get user's inventory items."""
    result = await db.execute(
        select(InventoryItem).where(InventoryItem.user_id == user_id)
    )
    items = result.scalars().all()
    merged: dict[str, dict] = {}
    for item in items:
        if item.quantity <= 0:
            continue
        item_id = canonical_item_id(item.item_id)
        defined = DISPLAY_MAP.get(item_id, DISPLAY_MAP.get(item.item_id, {}))
        if item_id in MATERIAL_MAP or item.item_id in MATERIAL_MAP:
            category = "material"
        elif item_id in FORGE_ITEM_MAP or item.item_id in FORGE_ITEM_MAP:
            category = FORGE_ITEM_MAP.get(item_id, FORGE_ITEM_MAP.get(item.item_id, {})).get("category", "tool")
        else:
            category = ITEM_MAP.get(item_id, {}).get("category", "")
        if item_id in merged:
            merged[item_id]["quantity"] += item.quantity
            continue
        merged[item_id] = {
            "item_id": item_id,
            "quantity": item.quantity,
            "name": defined.get("name", item_id),
            "description": defined.get("description", ""),
            "category": category,
        }
    order = (
        [item["item_id"] for item in SHOP_ITEMS]
        + [item["item_id"] for item in MINING_MATERIALS]
        + [item["item_id"] for item in FORGE_BLUEPRINTS]
    )
    return sorted(
        merged.values(),
        key=lambda row: order.index(row["item_id"]) if row["item_id"] in order else len(order),
    )


async def purchase_item(db: AsyncSession, user_id: str, item_id: str, quantity: int = 1) -> dict:
    """Purchase an item from the shop.

    Dust is deducted and the inventory row is upserted on ``db`` so a failure
    rolls both writes back. ``spend_dust`` must succeed before the item is granted.
    """
    if item_id not in ITEM_MAP:
        return {"success": False, "error": "Item not found"}
    
    item_def = ITEM_MAP[item_id]
    total_cost = item_def["cost"] * quantity
    
    from app.services.currency_service import spend_dust

    success, _new_balance = await spend_dust(
        user_id,
        total_cost,
        f"shop_purchase_{item_id}",
        session=db,
    )
    if not success:
        return {"success": False, "error": "Insufficient dust"}
    
    try:
        result = await db.execute(
            select(InventoryItem).where(
                InventoryItem.user_id == user_id,
                InventoryItem.item_id == item_id,
            )
        )
        inv_item = result.scalar_one_or_none()
        
        if inv_item:
            inv_item.quantity += quantity
        else:
            inv_item = InventoryItem(
                user_id=user_id,
                item_id=item_id,
                quantity=quantity,
            )
            db.add(inv_item)
        
        await db.commit()
    except Exception:
        await db.rollback()
        raise
    
    return {
        "success": True,
        "item_id": item_id,
        "quantity": quantity,
        "total_cost": total_cost,
    }


async def _companion_is_on_expedition(
    db: AsyncSession,
    user_id: str,
    companion: Companion,
) -> bool:
    """True when the companion is away on a dispatched expedition."""
    if companion.current_state in EXPEDITION_STATES:
        return True

    result = await db.execute(
        select(Expedition).where(
            Expedition.user_id == user_id,
            Expedition.status == "dispatched",
        )
    )
    companion_uuid = str(companion.uuid)
    for expedition in result.scalars().all():
        uuids = (expedition.result or {}).get("companion_uuids") or []
        if companion_uuid in {str(uuid) for uuid in uuids}:
            return True
    return False


async def _usable_inventory_row(
    db: AsyncSession,
    user_id: str,
    item_id: str,
) -> Optional[InventoryItem]:
    """Find a positive-quantity row for the item, including legacy aliases."""
    lookup_ids = [item_id]
    if item_id == "imprint_elixir":
        lookup_ids.append("imprint_boost")

    result = await db.execute(
        select(InventoryItem).where(
            InventoryItem.user_id == user_id,
            InventoryItem.item_id.in_(lookup_ids),
            InventoryItem.quantity > 0,
        )
    )
    rows = list(result.scalars().all())
    for preferred in lookup_ids:
        for row in rows:
            if row.item_id == preferred:
                return row
    return None


async def use_item_on_companion(
    db: AsyncSession,
    user_id: str,
    companion_uuid: str,
    item_id: str,
) -> dict:
    """Use an inventory item on a companion.

    Dust, care meters, imprint, origin_metadata, and inventory quantity all
    commit on ``db``. Unknown effects are rejected before inventory changes.
    """
    item_id = canonical_item_id(item_id)
    if item_id not in ITEM_MAP:
        return {"success": False, "error": "Item not found"}

    item_def = ITEM_MAP[item_id]
    effect = item_def.get("effect", {})
    if not _effect_is_supported(effect):
        return {"success": False, "error": "Unsupported item effect"}
    
    # Verify companion ownership
    result = await db.execute(
        select(Companion).where(
            Companion.uuid == companion_uuid,
            Companion.user_id == user_id,
        )
    )
    companion = result.scalar_one_or_none()
    if not companion:
        return {"success": False, "error": "Companion not found"}

    if await _companion_is_on_expedition(db, user_id, companion):
        return {"success": False, "error": "Companion is currently on an expedition"}
    
    # Check inventory, including legacy imprint_boost rows
    inv_item = await _usable_inventory_row(db, user_id, item_id)
    if not inv_item:
        return {"success": False, "error": "Item not in inventory"}
    
    # Get care state
    result = await db.execute(
        select(CareState).where(CareState.companion_uuid == companion_uuid)
    )
    care_state = result.scalar_one_or_none()
    if not care_state:
        return {"success": False, "error": "Care state not found"}
    
    # Apply effect based on item type
    dust_gained = 0
    action_type = effect.get("type", "")
    
    if action_type == "care" and effect.get("action") == "feed":
        # Check diet compatibility
        feed_item_id = item_id
        compatible_feeds = FEED_ITEMS.get(companion.diet, [])
        if feed_item_id not in compatible_feeds:
            return {
                "success": False,
                "error": f"{companion.species} is a {companion.diet} and cannot eat {item_def['name']}",
            }
        
        # Apply hunger restore
        hunger_restore = effect.get("value", 0.4)
        care_state.hunger = min(1.0, care_state.hunger + hunger_restore)
        
        # Award dust (30% of item cost)
        dust_gained = floor(item_def["cost"] * DUST_PAYOUT_RATE)
        # Add maturation progress (premium feed = 3%, basic = 1%)
        if item_id in ("jerky", "crops"):
            companion.maturation_progress = min(1.0, companion.maturation_progress + MATURATION_PER_PREMIUM_FEED)
        else:
            companion.maturation_progress = min(1.0, companion.maturation_progress + MATURATION_PER_FEED)
        
    elif action_type == "care" and effect.get("action") == "clean":
        # Apply cleanliness restore
        clean_restore = effect.get("value", 1.0)
        care_state.cleanliness = min(1.0, care_state.cleanliness + clean_restore)
        
        # Award dust (30% of item cost)
        dust_gained = floor(item_def["cost"] * DUST_PAYOUT_RATE)
        # Add maturation progress
        companion.maturation_progress = min(1.0, companion.maturation_progress + MATURATION_PER_CLEAN)
        
    elif action_type == "imprint_elixir":
        # Check if companion already used an elixir
        if companion.origin_metadata and companion.origin_metadata.get("_imprint_elixir_used"):
            return {"success": False, "error": "This companion has already used an Imprint Elixir"}
        # Apply 50% imprint boost
        imprint_boost = effect.get("value", 0.5)
        companion.imprint_level = min(100, companion.imprint_level + int(imprint_boost * 100))
        dust_gained = 0  # Premium item, no dust back
        # Mark as used
        if not companion.origin_metadata:
            companion.origin_metadata = {}
        companion.origin_metadata["_imprint_elixir_used"] = True
        from sqlalchemy.orm import attributes
        attributes.flag_modified(companion, "origin_metadata")
        
    elif action_type == "care_all":
        # Restore all meters
        restore_value = effect.get("value", 0.7)
        care_state.hunger = min(1.0, care_state.hunger + restore_value)
        care_state.cleanliness = min(1.0, care_state.cleanliness + restore_value)
        care_state.energy = min(1.0, care_state.energy + restore_value)
        care_state.morale = min(1.0, care_state.morale + restore_value)
        dust_gained = floor(item_def["cost"] * DUST_PAYOUT_RATE)
    
    try:
        # Consume item
        inv_item.quantity -= 1

        # Award dust on this session so the reward commits with the item use
        if dust_gained > 0:
            from app.services.currency_service import award_dust_in_session
            await award_dust_in_session(
                db, user_id, dust_gained, f"care_{action_type}_{item_id}"
            )

        await db.commit()
    except Exception:
        await db.rollback()
        raise
    
    # Check for life stage progression
    from app.services.companion_service import update_life_stage
    await update_life_stage(db, companion_uuid)
    
    return {
        "success": True,
        "item_id": item_id,
        "action": action_type,
        "dust_gained": dust_gained,
        "care_state": {
            "hunger": care_state.hunger,
            "energy": care_state.energy,
            "morale": care_state.morale,
            "cleanliness": care_state.cleanliness,
        },
        "imprint_level": companion.imprint_level,
        "maturation_progress": companion.maturation_progress,
    }


async def perform_free_care_action(
    db: AsyncSession,
    user_id: str,
    companion_uuid: str,
    action_type: str,
) -> dict:
    """Perform a free care action (imprint or rest)."""
    if action_type not in ("imprint", "rest"):
        return {"success": False, "error": "Only imprint and rest are free actions"}
    
    # Verify companion ownership
    result = await db.execute(
        select(Companion).where(
            Companion.uuid == companion_uuid,
            Companion.user_id == user_id,
        )
    )
    companion = result.scalar_one_or_none()
    if not companion:
        return {"success": False, "error": "Companion not found"}
    
    # Get care state
    result = await db.execute(
        select(CareState).where(CareState.companion_uuid == companion_uuid)
    )
    care_state = result.scalar_one_or_none()
    if not care_state:
        return {"success": False, "error": "Care state not found"}
    
    # Check cooldowns (stored in origin_metadata)
    now = datetime.now(timezone.utc)
    if not companion.origin_metadata:
        companion.origin_metadata = {}
    
    if action_type == "imprint":
        last_imprint = companion.origin_metadata.get("_last_imprint_at")
        if last_imprint:
            last_dt = datetime.fromisoformat(last_imprint)
            hours_since = (now - last_dt).total_seconds() / 3600
            if hours_since < IMPRINT_COOLDOWN_HOURS:
                remaining = IMPRINT_COOLDOWN_HOURS - hours_since
                return {"success": False, "error": f"Imprint on cooldown. {remaining:.1f}h remaining"}
        
    elif action_type == "rest":
        last_rest = companion.origin_metadata.get("_last_rest_at")
        if last_rest:
            last_dt = datetime.fromisoformat(last_rest)
            hours_since = (now - last_dt).total_seconds() / 3600
            if hours_since < REST_COOLDOWN_HOURS:
                remaining = REST_COOLDOWN_HOURS - hours_since
                return {"success": False, "error": f"Rest on cooldown. {remaining:.1f}h remaining"}
    
    dust_gained = 0
    
    if action_type == "imprint":
        # Free imprint: +10% imprint, +5 dust
        companion.imprint_level = min(100, companion.imprint_level + FREE_IMPRINT_GAIN)
        dust_gained = FREE_IMPRINT_DUST
        # Update cooldown
        companion.origin_metadata["_last_imprint_at"] = now.isoformat()
        # Add maturation progress
        companion.maturation_progress = min(1.0, companion.maturation_progress + MATURATION_PER_IMPRINT)
        
    elif action_type == "rest":
        # Free rest: +25% energy, +1 dust
        care_state.energy = min(1.0, care_state.energy + FREE_REST_ENERGY)
        dust_gained = FREE_REST_DUST
        # Update cooldown
        companion.origin_metadata["_last_rest_at"] = now.isoformat()
        # Add maturation progress
        companion.maturation_progress = min(1.0, companion.maturation_progress + MATURATION_PER_REST)
    
    # Flag origin_metadata as modified
    from sqlalchemy.orm import attributes
    attributes.flag_modified(companion, "origin_metadata")
    
    # Award dust
    if dust_gained > 0:
        from app.services.currency_service import award_dust
        await award_dust(user_id, dust_gained, f"care_{action_type}_free")
    
    # Check for life stage progression
    from app.services.companion_service import update_life_stage
    await update_life_stage(db, companion_uuid)
    
    await db.commit()
    
    return {
        "success": True,
        "action": action_type,
        "dust_gained": dust_gained,
        "imprint_level": companion.imprint_level,
        "maturation_progress": companion.maturation_progress,
        "care_state": {
            "hunger": care_state.hunger,
            "energy": care_state.energy,
            "morale": care_state.morale,
            "cleanliness": care_state.cleanliness,
        },
    }
