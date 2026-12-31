"""Stonecrest Edge world harvest — layout, unlock, tools, and atomic rewards."""
from __future__ import annotations

import json
import math
import os
import random
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import redis.asyncio as redis
from sqlalchemy import select
from sqlalchemy.exc import DataError, StatementError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import Companion, CurrencyLedger, InventoryItem
from app.services.currency_service import award_dust_in_session, award_shards_in_session
from app.services.forge_service import (
    GEAR_ITEM_IDS,
    persist_equipped_tool_tier,
    resolve_equipped_tool_tier,
    tool_tier_key,
    unlocked_tool_tiers,
)

MATERIALS_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "mining_materials.json")
with open(MATERIALS_PATH) as f:
    MINING_MATERIALS = json.load(f)["materials"]

MATERIAL_MAP = {item["item_id"]: item for item in MINING_MATERIALS}

ZONE_ID = "stonecrest_edge"
IMPRINT_THRESHOLD = 25
DAILY_HARVEST_CAP = 40
DAILY_HARVEST_CAP_ENABLED = False
DUST_SOURCE = "world_harvest"
SHARD_SOURCE = "world_harvest"
MIN_STRIKE_MS = 350
ASSIST_STRIKE_MS = 2000
MAX_ASSIST_CREDIT = 2
TOOL_RANK = {"stone": 1, "metal": 2, "tek": 3}
TIER_TOO_LOW = "Tier too low — craft a Metal Pickaxe at the Forge"
ET = ZoneInfo("America/New_York")
EXPEDITION_STATES = {"on_expedition", "expedition"}
FIELD_COMPANIONS = (
    "dodo",
    "parasaur",
    "ankylo",
    "raptor",
    "dilo",
    "trike",
    "stego",
    "carno",
    "rex",
    "spino",
    "allo",
    "mantis",
    "ptera",
    "argent",
)
DEFAULT_FIELD_COMPANION = "dodo"
FIELD_COMPANION_ERROR = "companion must be one of the 14 TekTribe field species"
ANKYLO_STRIKE_NODES = frozenset({"copper_vein", "stonecrest_crystal"})
HARNESS_NODE_TYPES = frozenset({"copper_vein", "stonecrest_crystal", "mycelial_geode"})
HARNESS_BONUS_NOTE = "Reinforced Harness +25%"
SONAR_RADIUS_M = 20.0
SONAR_COOLDOWN_S = 10.0
SONAR_REVEAL_S = 12.0
SONAR_COLLAR_RADIUS_M = 24.0
SONAR_COLLAR_COOLDOWN_S = 7.5
SONAR_COLLAR_REVEAL_S = 15.0
BURIED_VEIN_HIDDEN = "This buried vein is concealed — ping with Parasaur Sonar"
SONAR_REQUIRES_PARASAUR = "Parasaur Sonar Ping requires Parasaur as the active field companion"

TOOL_GLB = {
    "stone": "/assets/3d/tools/pickaxe_stone_v02.glb",
    "metal": "/assets/3d/tools/pickaxe_metal_v02.glb",
    "tek": "/assets/3d/tools/pickaxe_tek_v02.glb",
}

# Adept Adventurer baseline yields by equipped pickaxe tier.
TIER_YIELDS: dict[str, dict[str, tuple[str, int, int]]] = {
    "stone": {
        "stone_outcrop": ("stone_chip", 4, 6),
        "copper_vein": ("copper_ore", 1, 2),
    },
    "metal": {
        "stone_outcrop": ("stone_chip", 8, 10),
        "copper_vein": ("copper_ore", 5, 7),
        "stonecrest_crystal": ("stonecrest_crystal", 4, 6),
        "mycelial_geode": ("mycelial_geode", 2, 3),
    },
    "tek": {
        "stone_outcrop": ("stone_chip", 12, 14),
        "copper_vein": ("copper_ore", 9, 11),
        "stonecrest_crystal": ("stonecrest_crystal", 8, 10),
        "mycelial_geode": ("mycelial_geode", 5, 7),
    },
}

STRIKES_BY_TIER: dict[str, dict[str, int]] = {
    "stone": {
        "stone_outcrop": 3,
        "copper_vein": 4,
        "stonecrest_crystal": 5,
        "mycelial_geode": 6,
    },
    "metal": {
        "stone_outcrop": 3,
        "copper_vein": 3,
        "stonecrest_crystal": 4,
        "mycelial_geode": 4,
    },
    "tek": {
        "stone_outcrop": 2,
        "copper_vein": 2,
        "stonecrest_crystal": 3,
        "mycelial_geode": 3,
    },
}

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
    {"node_id": "se_geode_01", "type": "mycelial_geode", "x": -12, "z": -8, "strikes_required": 6, "min_tool": "metal", "respawn_seconds": 5400},
    {"node_id": "se_geode_02", "type": "mycelial_geode", "x": 12, "z": 12, "strikes_required": 6, "min_tool": "metal", "respawn_seconds": 5400},
    {"node_id": "se_buried_geode_01", "type": "mycelial_geode", "x": -6, "z": 6, "strikes_required": 6, "min_tool": "metal", "respawn_seconds": 5400, "buried": True},
    {"node_id": "se_buried_geode_02", "type": "mycelial_geode", "x": 8, "z": -4, "strikes_required": 6, "min_tool": "metal", "respawn_seconds": 5400, "buried": True},
    {"node_id": "se_buried_geode_03", "type": "mycelial_geode", "x": -10, "z": 2, "strikes_required": 6, "min_tool": "metal", "respawn_seconds": 5400, "buried": True},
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


def field_companion_key(user_id: str) -> str:
    return f"world:companion:{user_id}"


def sonar_cooldown_key(user_id: str) -> str:
    return f"world:sonar:cd:{user_id}"


def sonar_reveal_key(user_id: str, node_id: str) -> str:
    return f"world:sonar:reveal:{user_id}:{node_id}"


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


def _best_species_companion(
    companions: list[Companion],
    species: str,
) -> Companion | None:
    key = (species or "").strip().lower()
    matches = [
        companion
        for companion in companions
        if (companion.species or "").strip().lower() == key
    ]
    if not matches:
        return None
    idle = [companion for companion in matches if not _on_expedition(companion)]
    pool = idle or matches
    return max(
        pool,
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
        "has_3d": species.strip().lower() in FIELD_COMPANIONS,
    }


async def _ttl_or_zero(client: redis.Redis, key: str) -> int:
    ttl = await client.ttl(key)
    if ttl is None or ttl < 0:
        return 0
    return int(ttl)


async def _pttl_seconds(client: redis.Redis, key: str) -> float:
    ttl_ms = await client.pttl(key)
    if ttl_ms is None or ttl_ms < 0:
        return 0.0
    return round(ttl_ms / 1000.0, 3)


def _as_float(value: object, field: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise WorldError(400, f"{field} must be a number")
    number = float(value)
    if not math.isfinite(number):
        raise WorldError(400, f"{field} must be a finite number")
    return number


def is_buried_node(node: dict) -> bool:
    return bool(node.get("buried"))


def sonar_tuning(owned: dict[str, int]) -> dict:
    collar = owned.get("gear_parasaur_collar", 0) > 0
    return {
        "collar_equipped": collar,
        "collar_active": collar,
        "radius_m": SONAR_COLLAR_RADIUS_M if collar else SONAR_RADIUS_M,
        "cooldown_s": SONAR_COLLAR_COOLDOWN_S if collar else SONAR_COOLDOWN_S,
        "reveal_duration_s": SONAR_COLLAR_REVEAL_S if collar else SONAR_REVEAL_S,
        "cooldown_delta_s": (SONAR_COLLAR_COOLDOWN_S - SONAR_COOLDOWN_S) if collar else 0,
        "pin_duration_s": SONAR_COLLAR_REVEAL_S if collar else SONAR_REVEAL_S,
    }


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
        "harvests_today": used,
        "harvests_cap": DAILY_HARVEST_CAP if DAILY_HARVEST_CAP_ENABLED else None,
        "daily_cap": DAILY_HARVEST_CAP if DAILY_HARVEST_CAP_ENABLED else None,
        "cap_enabled": DAILY_HARVEST_CAP_ENABLED,
        "reset_at": next_et_midnight_iso(),
    }


async def load_inventory_quantities(db: AsyncSession, user_id: str) -> dict[str, int]:
    result = await db.execute(select(InventoryItem).where(InventoryItem.user_id == user_id))
    return {row.item_id: int(row.quantity or 0) for row in result.scalars().all()}


def equipped_gear_ids(owned: dict[str, int]) -> list[str]:
    return [item_id for item_id in GEAR_ITEM_IDS if owned.get(item_id, 0) > 0]


def tools_payload(owned: dict[str, int]) -> list[dict]:
    unlocked = unlocked_tool_tiers(owned)
    return [
        {"tier": tier, "glb": TOOL_GLB[tier], "unlocked": tier in unlocked}
        for tier in ("stone", "metal", "tek")
    ]


async def resolve_tool_tier(
    user_id: str,
    owned: dict[str, int],
    db: AsyncSession | None = None,
) -> str:
    return await resolve_equipped_tool_tier(user_id, owned, db)


async def resolve_field_companion(user_id: str) -> str:
    client = _redis()
    try:
        stored = await client.get(field_companion_key(user_id))
    finally:
        await client.aclose()
    if stored in FIELD_COMPANIONS:
        return stored
    return DEFAULT_FIELD_COMPANION


def parasaur_sonar_payload(owned: dict[str, int], cooldown_remaining_s: float = 0.0) -> dict:
    tuning = sonar_tuning(owned)
    return {
        **tuning,
        "cooldown_remaining_s": cooldown_remaining_s,
    }


def strikes_for(node_type: str, tool_tier: str, *, ankylo_active: bool = False) -> int:
    needed = STRIKES_BY_TIER.get(tool_tier, STRIKES_BY_TIER["stone"]).get(node_type, 3)
    if ankylo_active and node_type in ANKYLO_STRIKE_NODES:
        return max(1, needed - 1)
    return needed


def ankylo_field_role_active(field_companion: str, companions: list[Companion]) -> bool:
    return field_companion == "ankylo" and _best_species_companion(companions, "ankylo") is not None


def harness_bonus_for(
    node_type: str,
    item_id: str,
    base_quantity: int,
    owned: dict[str, int],
    *,
    field_companion: str | None,
    species: str | None,
    ankylo_owned: bool = False,
) -> dict | None:
    """+25% yield (rounded up, at least +1) when the harness is bound to Ankylo."""
    if owned.get("gear_ankylo_harness", 0) <= 0:
        return None
    if node_type not in HARNESS_NODE_TYPES:
        return None
    field_key = (field_companion or "").strip().lower()
    species_key = (species or "").strip().lower()
    field_bound = field_key == "ankylo" and ankylo_owned
    # Server-side active field companion is authoritative; keep the legacy
    # explicit Ankylo companion_uuid path for older harvest clients/tests.
    if not field_bound and species_key != "ankylo":
        return None
    amount = max(1, math.ceil(base_quantity * 0.25))
    return {
        "item_id": item_id,
        "amount": amount,
        "note": HARNESS_BONUS_NOTE,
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

    owned = await load_inventory_quantities(db, user_id)
    tool_tier = await resolve_tool_tier(user_id, owned, db)
    field_companion = await resolve_field_companion(user_id)
    field_by_species = {
        species: _best_species_companion(companions, species)
        for species in FIELD_COMPANIONS
    }
    matched_field = field_by_species.get(field_companion)
    active = requested or matched_field or _pick_active_companion(companions, None)
    gear = equipped_gear_ids(owned)
    satchel_active = "gear_dodo_satchel" in gear and field_companion == "dodo"
    ankylo_active = ankylo_field_role_active(field_companion, companions)

    client = _redis()
    try:
        nodes = []
        for node in NODE_LAYOUT:
            buried = is_buried_node(node)
            reveal_remaining = (
                await _pttl_seconds(client, sonar_reveal_key(user_id, node["node_id"]))
                if buried
                else 0.0
            )
            nodes.append(
                {
                    "node_id": node["node_id"],
                    "type": node["type"],
                    "x": node["x"],
                    "z": node["z"],
                    "strikes_required": strikes_for(
                        node["type"],
                        tool_tier,
                        ankylo_active=ankylo_active,
                    ),
                    "min_tool": node["min_tool"],
                    "respawn_in": await _ttl_or_zero(client, node_respawn_key(user_id, node["node_id"])),
                    "buried": buried,
                    "revealed": (not buried) or reveal_remaining > 0,
                    "reveal_remaining_s": reveal_remaining if buried else 0,
                }
            )
        used = await _daily_used(client, user_id)
        sonar_cd = await _pttl_seconds(client, sonar_cooldown_key(user_id))
    finally:
        await client.aclose()

    sonar = parasaur_sonar_payload(owned, sonar_cd)
    return {
        "zone_id": ZONE_ID,
        "unlocked": unlocked,
        "unlock": unlock,
        "tool_tier": tool_tier,
        "tools": tools_payload(owned),
        "equipped_gear": gear,
        "parasaur_sonar": sonar,
        "sonar": sonar,
        "pickup_radius_bonus_m": 3 if satchel_active else 0,
        "tek_magnet_m": 2.75 if tool_tier == "tek" else 0,
        "active_companion": _companion_payload(active),
        "active_field_companion": field_companion,
        "field_companions": {
            species: _companion_payload(field_by_species[species])
            for species in FIELD_COMPANIONS
        },
        "active_guide": {"guide_id": "overseer", "glb": None},
        "nodes": nodes,
        "daily": _daily_payload(used),
    }


async def equip_tool(db: AsyncSession, user_id: str, tool_tier: str) -> dict:
    if tool_tier not in TOOL_RANK:
        raise WorldError(400, "tool_tier must be stone, metal, or tek")
    owned = await load_inventory_quantities(db, user_id)
    if tool_tier not in unlocked_tool_tiers(owned):
        raise WorldError(403, "That pickaxe tier is locked")
    await persist_equipped_tool_tier(user_id, tool_tier, db)
    return {"success": True, "tool_tier": tool_tier}


async def equip_field_companion(user_id: str, companion: str) -> dict:
    key = (companion or "").strip().lower()
    if key not in FIELD_COMPANIONS:
        raise WorldError(400, FIELD_COMPANION_ERROR)
    client = _redis()
    try:
        await client.set(field_companion_key(user_id), key)
    finally:
        await client.aclose()
    return {"success": True, "active_field_companion": key, "companion": key}


async def pulse_sonar(db: AsyncSession, user_id: str, payload: dict) -> dict:
    companions = await _load_companions(db, user_id)
    unlocked, _unlock = _unlock_payload(companions)
    if not unlocked:
        raise WorldError(403, "Reach 25 imprint with any companion")

    field_companion = await resolve_field_companion(user_id)
    if field_companion != "parasaur":
        raise WorldError(400, SONAR_REQUIRES_PARASAUR)

    origin_x = _as_float(payload.get("x"), "x")
    origin_z = _as_float(payload.get("z"), "z")
    owned = await load_inventory_quantities(db, user_id)
    tuning = sonar_tuning(owned)
    radius = float(tuning["radius_m"])
    cooldown_s = float(tuning["cooldown_s"])
    reveal_s = float(tuning["reveal_duration_s"])

    client = _redis()
    try:
        remaining = await _pttl_seconds(client, sonar_cooldown_key(user_id))
        if remaining > 0:
            raise WorldError(
                429,
                "Sonar Ping is cooling down",
                extra={"cooldown_remaining_s": remaining},
            )

        revealed_nodes: list[dict] = []
        revealed_ids: list[str] = []
        reveal_ms = max(1, int(round(reveal_s * 1000)))
        for node in NODE_LAYOUT:
            if not is_buried_node(node):
                continue
            dist = math.hypot(float(node["x"]) - origin_x, float(node["z"]) - origin_z)
            if dist > radius:
                continue
            respawn_in = await _ttl_or_zero(client, node_respawn_key(user_id, node["node_id"]))
            await client.set(sonar_reveal_key(user_id, node["node_id"]), "1", px=reveal_ms)
            revealed_ids.append(node["node_id"])
            revealed_nodes.append(
                {
                    "node_id": node["node_id"],
                    "type": node["type"],
                    "x": node["x"],
                    "z": node["z"],
                    "min_tool": node["min_tool"],
                    "buried": True,
                    "revealed": True,
                    "reveal_remaining_s": reveal_s,
                    "respawn_in": respawn_in,
                    "distance_m": round(dist, 3),
                }
            )

        cooldown_ms = max(1, int(round(cooldown_s * 1000)))
        await client.set(sonar_cooldown_key(user_id), "1", px=cooldown_ms)
    finally:
        await client.aclose()

    return {
        "radius": radius,
        "cooldown_s": cooldown_s,
        "reveal_duration_s": reveal_s,
        "collar_active": bool(tuning["collar_active"]),
        "revealed_node_ids": revealed_ids,
        "revealed_nodes": revealed_nodes,
        "origin": {"x": origin_x, "z": origin_z},
    }


def roll_node_rewards(
    node_type: str,
    tool_tier: str,
    species: str | None,
    owned: dict[str, int],
    field_companion: str | None = None,
    ankylo_owned: bool = False,
) -> tuple[int, int, dict[str, int], dict | None, dict | None]:
    """Return Dust, Shards, material quantities, bonus roll, and harness bonus."""
    yields = TIER_YIELDS.get(tool_tier, {})
    spec = yields.get(node_type)
    if spec is None:
        raise WorldError(409, TIER_TOO_LOW)

    item_id, low, high = spec
    quantities = {item_id: random.randint(low, high)}
    dust = 0
    shards = 0
    bonus_roll = None
    species_key = (species or "").lower()

    if tool_tier == "tek":
        if random.random() < 0.25:
            shards = 1
            bonus_roll = {"kind": "shard", "amount": 1}
        else:
            dust = random.randint(3, 6)
            bonus_roll = {"kind": "dust", "amount": dust}

    if owned.get("gear_dodo_satchel", 0) > 0 and species_key == "dodo":
        if random.random() < 0.10:
            extra = random.randint(2, 4)
            dust += extra
            if bonus_roll is None:
                bonus_roll = {"kind": "dodo_dust", "amount": extra}
            else:
                bonus_roll = {**bonus_roll, "dodo_dust": extra}

    harness_bonus = harness_bonus_for(
        node_type,
        item_id,
        quantities[item_id],
        owned,
        field_companion=field_companion,
        species=species,
        ankylo_owned=ankylo_owned,
    )
    if harness_bonus is not None:
        quantities[item_id] += int(harness_bonus["amount"])

    return dust, shards, quantities, bonus_roll, harness_bonus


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
    owned = await load_inventory_quantities(db, user_id)
    tool_tier = await resolve_tool_tier(user_id, owned, db)

    client = _redis()
    try:
        respawn_in = await _ttl_or_zero(client, node_respawn_key(user_id, node_id))
        used = await _daily_used(client, user_id)
    finally:
        await client.aclose()

    if respawn_in > 0:
        raise WorldError(409, "Node is respawning", extra={"respawn_in": respawn_in})

    buried = is_buried_node(node)
    revealed_buried = False
    if buried:
        client = _redis()
        try:
            reveal_remaining = await _pttl_seconds(client, sonar_reveal_key(user_id, node_id))
        finally:
            await client.aclose()
        if reveal_remaining <= 0:
            raise WorldError(409, BURIED_VEIN_HIDDEN)
        revealed_buried = True

    if TOOL_RANK[tool_tier] < TOOL_RANK[node["min_tool"]]:
        raise WorldError(409, TIER_TOO_LOW)

    strikes = _as_int(strikes, "strikes")
    client_elapsed_ms = _as_int(client_elapsed_ms, "client_elapsed_ms")
    if not isinstance(companion_assisting, bool):
        raise WorldError(400, "companion_assisting must be a boolean")

    companion = None
    if companion_uuid:
        if not isinstance(companion_uuid, str):
            raise WorldError(400, "companion_uuid must be a string")
        companion = await _find_owned_companion(db, user_id, companion_uuid)
        if companion is None:
            raise WorldError(403, "Companion not owned")

    assist_credit = 0
    if companion_assisting:
        if (
            companion is None
            or (companion.species or "").lower() != "dodo"
            or _on_expedition(companion)
        ):
            raise WorldError(400, "companion assist requires an owned Dodo that is not on expedition")
        assist_credit = min(MAX_ASSIST_CREDIT, client_elapsed_ms // ASSIST_STRIKE_MS)

    field_companion = await resolve_field_companion(user_id)
    ankylo_active = ankylo_field_role_active(field_companion, companions)
    needed = strikes_for(node["type"], tool_tier, ankylo_active=ankylo_active) - assist_credit
    if strikes < needed:
        raise WorldError(400, "not enough strikes")

    if client_elapsed_ms < MIN_STRIKE_MS * strikes:
        raise WorldError(400, "too_fast")

    if DAILY_HARVEST_CAP_ENABLED and used >= DAILY_HARVEST_CAP:
        raise WorldError(429, "Daily harvest cap reached")

    species = companion.species if companion is not None else None
    dust_gained, shards_gained, quantities, bonus_roll, harness_bonus = roll_node_rewards(
        node["type"],
        tool_tier,
        species,
        owned,
        field_companion=field_companion,
        ankylo_owned=_best_species_companion(companions, "ankylo") is not None,
    )

    collar_bonus = None
    if revealed_buried and owned.get("gear_parasaur_collar", 0) > 0:
        bonus_item = "mycelial_geode" if random.random() < 0.5 else "stonecrest_crystal"
        quantities[bonus_item] = quantities.get(bonus_item, 0) + 1
        defined = MATERIAL_MAP[bonus_item]
        collar_bonus = {
            "kind": "collar_bonus",
            "item_id": bonus_item,
            "name": defined["name"],
            "amount": 1,
            "note": f"Resonance Collar bonus: +1 {defined['name']}",
        }
        if bonus_roll is None:
            bonus_roll = collar_bonus
        else:
            bonus_roll = {**bonus_roll, "collar_bonus": collar_bonus}

    try:
        if dust_gained > 0:
            dust_balance = await award_dust_in_session(db, user_id, dust_gained, DUST_SOURCE)
        else:
            ledger = await db.get(CurrencyLedger, user_id)
            dust_balance = int(ledger.dust_balance or 0) if ledger else 0
        if shards_gained > 0:
            shard_balance = await award_shards_in_session(db, user_id, shards_gained, SHARD_SOURCE)
        else:
            ledger = await db.get(CurrencyLedger, user_id)
            shard_balance = int(ledger.shard_balance or 0) if ledger else 0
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
        "shards_gained": shards_gained,
        "bonus_roll": bonus_roll,
        "collar_bonus": collar_bonus,
        "harness_bonus": harness_bonus,
        "materials": materials,
        "dust_balance": dust_balance,
        "shard_balance": shard_balance,
        "tool_tier": tool_tier,
        "respawn_in": respawn_in,
        "daily": _daily_payload(int(new_used)),
    }
