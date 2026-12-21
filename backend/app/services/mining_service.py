"""Mining Pit — Seismic Strike rewards, unlock progress, and cooldown."""
import json
import os
import random
from datetime import datetime, timedelta, timezone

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

IMPRINT_THRESHOLD = 25
COOLDOWN_SECONDS = 7200
DUST_SOURCE = "mining_seismic_strike"
MIN_SCORE = 0
MAX_SCORE = 100
MIN_DURATION = 5
MAX_DURATION = 300

# Chance keys are rolled in this order so tests can script random.random().
CHANCE_ORDER = ("copper_ore", "stonecrest_crystal", "mycelial_geode")

TIERS = (
    {
        "name": "rough",
        "min_score": 0,
        "dust": 2,
        "guaranteed": {"stone_chip": 1},
        "chances": {},
    },
    {
        "name": "steady",
        "min_score": 25,
        "dust": 5,
        "guaranteed": {"stone_chip": 2},
        "chances": {"copper_ore": 0.30},
    },
    {
        "name": "clean",
        "min_score": 50,
        "dust": 8,
        "guaranteed": {"stone_chip": 2},
        "chances": {"copper_ore": 0.60, "stonecrest_crystal": 0.20},
    },
    {
        "name": "resonant",
        "min_score": 75,
        "dust": 12,
        "guaranteed": {"stone_chip": 3, "copper_ore": 1},
        "chances": {"stonecrest_crystal": 0.45, "mycelial_geode": 0.10},
    },
    {
        "name": "perfect_vein",
        "min_score": 90,
        "dust": 16,
        "guaranteed": {"stone_chip": 3, "copper_ore": 1},
        "chances": {"stonecrest_crystal": 0.70, "mycelial_geode": 0.25},
    },
)

ANKYLO_BONUS = {
    "species": "ankylo",
    "dust_bonus_percent": 10,
    "extra_stone_chip": 1,
    "stonecrest_crystal_chance_bonus_pp": 10,
    "summary": "+10% Dust, +1 Stone Chip, +10% Stonecrest Crystal",
}


class MiningError(Exception):
    """Domain error mapped to an HTTP status by the mining router."""

    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def tier_for_score(score: int) -> dict:
    """Return the reward tier for a normalized 0–100 score."""
    selected = TIERS[0]
    for tier in TIERS:
        if score >= tier["min_score"]:
            selected = tier
    return selected


def ankylo_bonus_for(species: str | None) -> dict | None:
    if species and species.lower() == "ankylo":
        return dict(ANKYLO_BONUS)
    return None


def _dust_with_bonus(base_dust: int, species: str) -> int:
    """Apply Ankylo's +10% Dust, rounded down.

    When the pre-bonus Dust is at least 10, the bonus is at least +1.
    The submitted score is never changed.
    """
    if species.lower() != "ankylo":
        return base_dust
    bonus = int(base_dust * 0.10)
    if base_dust >= 10:
        bonus = max(bonus, 1)
    return base_dust + bonus


def roll_rewards(score: int, species: str) -> tuple[str, int, dict[str, int]]:
    """Build Dust and material quantities for a score and companion species.

    Chance rolls use random.random() after companion bonuses are applied.
    Stonecrest Crystal chance gains +10 percentage points for an Ankylo
    (capped at 100%), including a tier whose base chance is 0.
    """
    tier = tier_for_score(score)
    dust = _dust_with_bonus(tier["dust"], species)
    quantities = {item_id: qty for item_id, qty in tier["guaranteed"].items() if qty > 0}

    chances = dict(tier["chances"])
    if species.lower() == "ankylo":
        crystal = chances.get("stonecrest_crystal", 0.0) + 0.10
        chances["stonecrest_crystal"] = min(1.0, crystal)
        quantities["stone_chip"] = quantities.get("stone_chip", 0) + 1

    for item_id in CHANCE_ORDER:
        chance = chances.get(item_id)
        if not chance:
            continue
        if random.random() < chance:
            quantities[item_id] = quantities.get(item_id, 0) + 1

    return tier["name"], dust, quantities


def _cooldown_key(user_id: str) -> str:
    return f"mining_cooldown:{user_id}"


async def _redis():
    return redis.Redis.from_url(settings.redis_url, decode_responses=True)


async def cooldown_remaining(user_id: str) -> int:
    """Seconds left on the user's Mining Pit cooldown. 0 when ready."""
    client = await _redis()
    try:
        ttl = await client.ttl(_cooldown_key(user_id))
    finally:
        await client.aclose()
    if ttl is None or ttl < 0:
        return 0
    return int(ttl)


async def _set_cooldown(user_id: str) -> str:
    """Store the cooldown only after rewards have committed. Returns ISO expiry."""
    expires_at = datetime.now(timezone.utc) + timedelta(seconds=COOLDOWN_SECONDS)
    client = await _redis()
    try:
        await client.setex(_cooldown_key(user_id), COOLDOWN_SECONDS, expires_at.isoformat())
    finally:
        await client.aclose()
    return expires_at.isoformat()


async def _load_companions(db: AsyncSession, user_id: str) -> list[Companion]:
    result = await db.execute(
        select(Companion).where(Companion.user_id == user_id)
    )
    companions = list(result.scalars().all())
    companions.sort(key=lambda companion: (-(companion.imprint_level or 0), str(companion.uuid)))
    return companions


def _best_companion(companions: list[Companion]) -> Companion | None:
    if not companions:
        return None
    return max(companions, key=lambda companion: (companion.imprint_level or 0, str(companion.name or "")))


def _unlock_payload(companions: list[Companion]) -> tuple[bool, dict]:
    best = _best_companion(companions)
    best_imprint = int(best.imprint_level or 0) if best else 0
    unlocked = best_imprint >= IMPRINT_THRESHOLD
    return unlocked, {
        "type": "imprint_level",
        "threshold": IMPRINT_THRESHOLD,
        "best_imprint": best_imprint,
        "companion_uuid": str(best.uuid) if best else None,
        "companion_name": best.name if best else None,
    }


def _miner_payload(companion: Companion) -> dict:
    return {
        "uuid": str(companion.uuid),
        "name": companion.name,
        "species": companion.species,
        "imprint_level": int(companion.imprint_level or 0),
        "bonus": ankylo_bonus_for(companion.species),
    }


async def get_status(db: AsyncSession, user_id: str) -> dict:
    companions = await _load_companions(db, user_id)
    unlocked, unlock = _unlock_payload(companions)
    return {
        "unlocked": unlocked,
        "unlock": unlock,
        "cooldown_remaining": await cooldown_remaining(user_id),
        "miners": [_miner_payload(companion) for companion in companions],
        "materials": MINING_MATERIALS,
    }


def _validate_submission(score: object, duration_seconds: object) -> tuple[int, int]:
    if isinstance(score, bool) or not isinstance(score, int) or not (MIN_SCORE <= score <= MAX_SCORE):
        raise MiningError(400, "Score must be an integer between 0 and 100")
    if (
        isinstance(duration_seconds, bool)
        or not isinstance(duration_seconds, int)
        or not (MIN_DURATION <= duration_seconds <= MAX_DURATION)
    ):
        raise MiningError(400, "Duration must be an integer between 5 and 300 seconds")
    return score, duration_seconds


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


async def _upsert_materials(
    db: AsyncSession,
    user_id: str,
    quantities: dict[str, int],
) -> list[dict]:
    """Insert or increment each awarded material on the open session."""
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


async def submit_mining(
    db: AsyncSession,
    user_id: str,
    companion_uuid: str,
    score: object,
    duration_seconds: object,
) -> dict:
    """Validate a Seismic Strike run and commit Dust plus materials together."""
    score, _duration_seconds = _validate_submission(score, duration_seconds)

    companion = await _find_owned_companion(db, user_id, str(companion_uuid))
    if companion is None:
        raise MiningError(404, "Companion not found")

    companions = await _load_companions(db, user_id)
    unlocked, _unlock = _unlock_payload(companions)
    if not unlocked:
        raise MiningError(
            403,
            "Mining Pit is locked. Reach 25 imprint with any companion",
        )

    remaining = await cooldown_remaining(user_id)
    if remaining > 0:
        raise MiningError(
            429,
            f"Mining Pit is on cooldown. Try again in {remaining} seconds",
        )

    tier_name, dust_gained, quantities = roll_rewards(score, companion.species or "")
    bonus_applied = (companion.species or "").lower() == "ankylo"

    try:
        dust_balance = await award_dust_in_session(
            db,
            user_id,
            dust_gained,
            DUST_SOURCE,
        )
        materials = await _upsert_materials(db, user_id, quantities)
        await db.commit()
    except Exception:
        await db.rollback()
        raise

    cooldown_until = await _set_cooldown(user_id)
    return {
        "success": True,
        "companion_uuid": str(companion.uuid),
        "score": score,
        "tier": tier_name,
        "dust_gained": dust_gained,
        "materials": materials,
        "companion_bonus": {
            "species": companion.species,
            "applied": bonus_applied,
        },
        "dust_balance": dust_balance,
        "cooldown_until": cooldown_until,
    }
