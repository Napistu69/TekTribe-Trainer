"""Stonecrest Edge world harvest — layout, unlock, and atomic rewards."""
from __future__ import annotations

import json
import os
import random
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import redis.asyncio as redis
from sqlalchemy import select
from sqlalchemy.exc import DataError, StatementError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import Companion, InventoryItem
from app.services.currency_service import award_dust_in_session

MATERIALS_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "mining_materials.json")
with open(MATERIALS_PATH) as f:
    MINING_MATERIALS = json.load(f)["materials"]

MATERIAL_MAP = {item["item_id"]: item for item in MINING_MATERIALS}

ZONE_ID = "stonecrest_edge"
IMPRINT_THRESHOLD = 25
DAILY_HARVEST_CAP = 40
DUST_SOURCE = "world_harvest"
MIN_STRIKE_MS = 600
ASSIST_STRIKE_MS = 2000
MAX_ASSIST_CREDIT = 2
TOOL_RANK = {"stone": 1, "metal": 2, "tek": 3}
PLAYER_TOOL_TIER = "stone"
ET = ZoneInfo("America/New_York")
EXPEDITION_STATES = {"on_expedition", "expedition"}

TOOLS = (
    {"tier": "stone", "glb": "/assets/3d/tools/pickaxe_stone_v02.glb", "unlocked": True},
    {"tier": "metal", "glb": "/assets/3d/tools/pickaxe_metal_v02.glb", "unlocked": False},
    {"tier": "tek", "glb": "/assets/3d/tools/pickaxe_tek_v02.glb", "unlocked": False},
)

# Fixed 4×4 m grid layout inside x, z ∈ [-20, 20].
NODE_LAYOUT: tuple[dict, ...] = (
    {"node_id": "se_stone_01", "type": "stone_outcrop", "x": -16, "z": -16, "strikes_required": 3, "min_tool": "stone", "respawn_seconds": 600},
    {"node_id": "se_stone_02", "type": "stone_outcrop", "x": -8, "z": -16, "strikes_required": 3, "min_tool": "stone", "respawn_seconds": 600},
    {"node_id": "se_stone_03", "type": "stone_outcrop", "x": 0, "z": -16, "strikes_required": 3, "min_tool": "stone", "respawn_seconds": 600},
    {"node_id": "se_stone_04", "type": "stone_outcrop", "x": 8, "z": -16, "strikes_required": 3, "min_tool": "stone", "respawn_seconds": 600},
    {"node_id": "se_stone_05", "type": "stone_outcrop", "x": 16, "z": -12, "strikes_required": 3, "min_tool": "stone", "respawn_seconds": 600},
    {"node_id": "se_stone_06", "type": "stone_outcrop", "x": -16, "z": -4, "strikes_required": 3, "min_tool": "stone", "respawn_seconds": 600},
    {"node_id": "se_stone_07", "type": "stone_outcrop", "x": -12, "z": 4, "strikes_required": 3, "min_tool": "stone", "respawn_seconds": 600},
    {"node_id": "se_stone_08", "type": "stone_outcrop", "x": 12, "z": 0, "strikes_required": 3, "min_tool": "stone", "respawn_seconds": 600},
    {"node_id": "se_stone_09", "type": "stone_outcrop", "x": 16, "z": 8, "strikes_required": 3, "min_tool": "stone", "respawn_seconds": 600},
    {"node_id": "se_stone_10", "type": "stone_outcrop", "x": -4, "z": 16, "strikes_required": 3, "min_tool": "stone", "respawn_seconds": 600},
    {"node_id": "se_copper_01", "type": "copper_vein", "x": -4, "z": -8, "strikes_required": 4, "min_tool": "stone", "respawn_seconds": 1200},
    {"node_id": "se_copper_02", "type": "copper_vein", "x": 4, "z": -8, "strikes_required": 4, "min_tool": "stone", "respawn_seconds": 1200},
    {"node_id": "se_copper_03", "type": "copper_vein", "x": -8, "z": 8, "strikes_required": 4, "min_tool": "stone", "respawn_seconds": 1200},
    {"node_id": "se_copper_04", "type": "copper_vein", "x": 8, "z": 8, "strikes_required": 4, "min_tool": "stone", "respawn_seconds": 1200},
    {"node_id": "se_copper_05", "type": "copper_vein", "x": 0, "z": 4, "strikes_required": 4, "min_tool": "stone", "respawn_seconds": 1200},
    {"node_id": "se_crystal_01", "type": "stonecrest_crystal", "x": -16, "z": 12, "strikes_required": 5, "min_tool": "metal", "respawn_seconds": 2700},
    {"node_id": "se_crystal_02", "type": "stonecrest_crystal", "x": 16, "z": -4, "strikes_required": 5, "min_tool": "metal", "respawn_seconds": 2700},
    {"node_id": "se_crystal_03", "type": "stonecrest_crystal", "x": 4, "z": 16, "strikes_required": 5, "min_tool": "metal", "respawn_seconds": 2700},
    {"node_id": "se_geode_01", "type": "mycelial_geode", "x": -12, "z": -8, "strikes_required": 6, "min_tool": "tek", "respawn_seconds": 5400},
    {"node_id": "se_geode_02", "type": "mycelial_geode", "x": 12, "z": 12, "strikes_required": 6, "min_tool": "tek", "respawn_seconds": 5400},
)

NODE_MAP = {node["node_id"]: node for node in NODE_LAYOUT}


class WorldError(Exception):
    """Domain error mapped to an HTTP status by the world router."""

    def __init__(self, status_code: int, detail, extra: dict | None = None):
        super().__init__(str(detail))
        self.status_code = status_code
        self.detail = detail
        self.extra = extra or {}


def _redis():
    return redis.Redis.from_url(settings.redis_url, decode_responses=True)


def node_respawn_key(user_id: str, node_id: str) -> str:
    return f"world:node:{user_id}:{node_id}"


def daily_harvest_key(user_id: str, day: str | None = None) -> str:
    stamp = day or datetime.now(ET).strftime("%Y%m%d")
    return f"world:daily:{user_id}:{stamp}"


def seconds_until_et_midnight() -> int:
    now = datetime.now(ET)
    nxt = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return max(1, int((nxt - now).total_seconds()))


def next_et_midnight_iso() -> str:
    now = datetime.now(ET)
    nxt = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return nxt.isoformat()


def _on_expedition(companion: Companion) -> bool:
    return (companion.current_state or "") in EXPEDITION_STATES


async def _load_companions(db: AsyncSession, user_id: str) -> list[Companion]:
    result = await db.execute(select(Companion).where(Companion.user_id == user_id))
    companions = list(result.scalars().all())
    companions.sort(key=lambda companion: (-(companion.imprint_level or 0), str(companion.uuid)))
    return companions


def _best_imprint(companions: list[Companion]) -> int:
    if not companions:
        return 0
    return max(int(companion.imprint_level or 0) for companion in companions)


def _unlock_payload(companions: list[Companion]) -> tuple[bool, dict]:
    best_imprint = _best_imprint(companions)
    unlocked = best_imprint >= IMPRINT_THRESHOLD
    return unlocked, {
        "type": "imprint_level",
        "threshold": IMPRINT_THRESHOLD,
        "best_imprint": best_imprint,
    }


async def _find_owned_companion(
    db: AsyncSession,
    user_id: str,
    companion_uuid: str,
) -> Companion | None:
    try:
        result = await db.execute(
            select(Companion).where(
                Companion.uuid == companion_uuid,
                Companion.user_id == user_id,
            )
        )
    except (DataError, StatementError, ValueError):
        await db.rollback()
        return None
    return result.scalar_one_or_none()


def _pick_active_companion(
    companions: list[Companion],
    requested: Companion | None,
) -> Companion | None:
    if requested is not None:
        return requested
    available = [companion for companion in companions if not _on_expedition(companion)]
    if not available:
        return None
    return max(
        available,
        key=lambda companion: (companion.imprint_level or 0, str(companion.uuid)),
    )


def _companion_payload(companion: Companion | None) -> dict | None:
    if companion is None:
        return None
    species = companion.species or ""
    return {
        "uuid": str(companion.uuid),
        "species": species,
        "name": companion.name,
        "has_3d": species.lower() == "dodo",
    }


async def _ttl_or_zero(client: redis.Redis, key: str) -> int:
    ttl = await client.ttl(key)
    if ttl is None or ttl < 0:
        return 0
    return int(ttl)


async def _daily_used(client: redis.Redis, user_id: str) -> int:
    raw = await client.get(daily_harvest_key(user_id))
    if raw is None:
        return 0
    try:
        return int(raw)
    except (TypeError, ValueError):
        return 0


def _daily_payload(used: int) -> dict:
    return {
        "harvests_used": used,
        "harvests_cap": DAILY_HARVEST_CAP,
        "reset_at": next_et_midnight_iso(),
    }


async def get_world_state(
    db: AsyncSession,
    user_id: str,
    companion_uuid: str | None = None,
) -> dict:
    companions = await _load_companions(db, user_id)
    unlocked, unlock = _unlock_payload(companions)

    requested = None
    if companion_uuid:
        requested = await _find_owned_companion(db, user_id, str(companion_uuid))
    active = _pick_active_companion(companions, requested)

    client = _redis()
    try:
        nodes = []
        for node in NODE_LAYOUT:
            nodes.append(
                {
                    "node_id": node["node_id"],
                    "type": node["type"],
                    "x": node["x"],
                    "z": node["z"],
                    "strikes_required": node["strikes_required"],
                    "min_tool": node["min_tool"],
                    "respawn_in": await _ttl_or_zero(client, node_respawn_key(user_id, node["node_id"])),
                }
            )
        used = await _daily_used(client, user_id)
    finally:
        await client.aclose()

    return {
        "zone_id": ZONE_ID,
        "unlocked": unlocked,
        "unlock": unlock,
        "tool_tier": PLAYER_TOOL_TIER,
        "tools": [dict(tool) for tool in TOOLS],
        "active_companion": _companion_payload(active),
        "active_guide": {"guide_id": "overseer", "glb": None},
        "nodes": nodes,
        "daily": _daily_payload(used),
    }


def roll_node_rewards(node_type: str, species: str | None) -> tuple[int, dict[str, int]]:
    """Return Dust and material quantities for a harvested node."""
    quantities: dict[str, int] = {}
    dust = 0
    species_key = (species or "").lower()

    if node_type == "stone_outcrop":
        quantities["stone_chip"] = random.randint(1, 2)
        if species_key == "ankylo":
            quantities["stone_chip"] += 1
        if random.random() < 0.25:
            dust = 1
    elif node_type == "copper_vein":
        quantities["copper_ore"] = 1
        quantities["stone_chip"] = 1
    elif node_type == "stonecrest_crystal":
        quantities["stonecrest_crystal"] = 1
        if random.random() < 0.50:
            quantities["copper_ore"] = 1
    elif node_type == "mycelial_geode":
        quantities["mycelial_geode"] = 1
        quantities["stonecrest_crystal"] = 1
    return dust, quantities


async def _upsert_materials(
    db: AsyncSession,
    user_id: str,
    quantities: dict[str, int],
) -> list[dict]:
    awarded: list[dict] = []
    now = datetime.now(timezone.utc)
    for item_id in ("stone_chip", "copper_ore", "stonecrest_crystal", "mycelial_geode"):
        quantity = quantities.get(item_id, 0)
        if quantity <= 0:
            continue
        defined = MATERIAL_MAP[item_id]
        result = await db.execute(
            select(InventoryItem).where(
                InventoryItem.user_id == user_id,
                InventoryItem.item_id == item_id,
            )
        )
        row = result.scalar_one_or_none()
        if row:
            row.quantity += quantity
            row.updated_at = now
        else:
            db.add(
                InventoryItem(
                    user_id=user_id,
                    item_id=item_id,
                    quantity=quantity,
                    updated_at=now,
                )
            )
        awarded.append(
            {
                "item_id": item_id,
                "name": defined["name"],
                "quantity": quantity,
                "rarity": defined["rarity"],
            }
        )
    return awarded


def _as_int(value: object, field: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise WorldError(400, f"{field} must be an integer")
    return value


async def harvest_node(
    db: AsyncSession,
    user_id: str,
    payload: dict,
) -> dict:
    """Validate a harvest in the locked order and commit rewards atomically."""
    zone_id = payload.get("zone_id")
    node_id = payload.get("node_id")
    companion_uuid = payload.get("companion_uuid")
    strikes = payload.get("strikes")
    companion_assisting = payload.get("companion_assisting", False)
    client_elapsed_ms = payload.get("client_elapsed_ms")

    companions = await _load_companions(db, user_id)
    unlocked, _unlock = _unlock_payload(companions)
    if not unlocked:
        raise WorldError(403, "Reach 25 imprint with any companion")

    if zone_id != ZONE_ID or not isinstance(node_id, str) or node_id not in NODE_MAP:
        raise WorldError(404, "Unknown node")

    node = NODE_MAP[node_id]
    client = _redis()
    try:
        respawn_in = await _ttl_or_zero(client, node_respawn_key(user_id, node_id))
        used = await _daily_used(client, user_id)
    finally:
        await client.aclose()

    if respawn_in > 0:
        raise WorldError(409, "Node is respawning", extra={"respawn_in": respawn_in})

    if TOOL_RANK[PLAYER_TOOL_TIER] < TOOL_RANK[node["min_tool"]]:
        raise WorldError(403, "tool_tier_too_low")

    strikes = _as_int(strikes, "strikes")
    client_elapsed_ms = _as_int(client_elapsed_ms, "client_elapsed_ms")
    if not isinstance(companion_assisting, bool):
        raise WorldError(400, "companion_assisting must be a boolean")

    companion = None
    if companion_uuid:
        if not isinstance(companion_uuid, str):
            raise WorldError(400, "companion_uuid must be a string")
        companion = await _find_owned_companion(db, user_id, companion_uuid)

    assist_credit = 0
    if companion_assisting:
        if (
            companion is None
            or (companion.species or "").lower() != "dodo"
            or _on_expedition(companion)
        ):
            raise WorldError(400, "companion assist requires an owned Dodo that is not on expedition")
        assist_credit = min(MAX_ASSIST_CREDIT, client_elapsed_ms // ASSIST_STRIKE_MS)

    needed = node["strikes_required"] - assist_credit
    if strikes < needed:
        raise WorldError(400, "not enough strikes")

    if client_elapsed_ms < MIN_STRIKE_MS * strikes:
        raise WorldError(400, "too_fast")

    if used >= DAILY_HARVEST_CAP:
        raise WorldError(429, "Daily harvest cap reached")

    species = companion.species if companion is not None else None
    dust_gained, quantities = roll_node_rewards(node["type"], species)

    try:
        if dust_gained > 0:
            dust_balance = await award_dust_in_session(db, user_id, dust_gained, DUST_SOURCE)
        else:
            from app.models import CurrencyLedger

            ledger = await db.get(CurrencyLedger, user_id)
            dust_balance = int(ledger.dust_balance or 0) if ledger else 0
        materials = await _upsert_materials(db, user_id, quantities)
        await db.commit()
    except Exception:
        await db.rollback()
        raise

    client = _redis()
    try:
        await client.setex(
            node_respawn_key(user_id, node_id),
            node["respawn_seconds"],
            "1",
        )
        daily_key = daily_harvest_key(user_id)
        new_used = await client.incr(daily_key)
        ttl = await client.ttl(daily_key)
        if ttl is None or ttl < 0:
            await client.expire(daily_key, seconds_until_et_midnight())
        respawn_in = node["respawn_seconds"]
    finally:
        await client.aclose()

    return {
        "success": True,
        "node_id": node_id,
        "dust_gained": dust_gained,
        "materials": materials,
        "dust_balance": dust_balance,
        "respawn_in": respawn_in,
        "daily": _daily_payload(int(new_used)),
    }
