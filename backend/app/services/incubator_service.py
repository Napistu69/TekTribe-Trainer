"""Incubator catalog, ownership, purchase, and per-egg incubation."""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Egg, UserIncubator

CATALOG_PATH = Path(__file__).parent.parent / "data" / "incubators.json"
with open(CATALOG_PATH) as f:
    CATALOG = json.load(f)

BASE_HATCH_SECONDS: dict[str, int] = CATALOG["base_hatch_seconds"]
INCUBATOR_DEFS: list[dict] = CATALOG["incubators"]
INCUBATOR_MAP: dict[str, dict] = {item["incubator_type"]: item for item in INCUBATOR_DEFS}

STARTER_TYPE = "hearth_permanent"
RARITY_ORDER = ["common", "uncommon", "rare", "epic", "legendary"]
CURRENCY_LABELS = {
    "dust": "Dust",
    "shard": "Shards",
    "cuboid": "Cuboids",
}


class IncubatorError(ValueError):
    """Raised when an incubator action cannot be completed."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.status_code = status_code


def get_catalog() -> dict:
    """Return hatch durations and incubator tier definitions."""
    return {
        "base_hatch_seconds": BASE_HATCH_SECONDS,
        "incubators": INCUBATOR_DEFS,
    }


def get_tier(incubator_type: str) -> dict:
    tier = INCUBATOR_MAP.get(incubator_type)
    if not tier:
        raise IncubatorError("Unknown incubator type")
    return tier


def _as_uuid(value) -> UUID:
    if isinstance(value, UUID):
        return value
    return UUID(str(value))


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def serialize_incubator(incubator: UserIncubator) -> dict:
    tier = INCUBATOR_MAP.get(incubator.incubator_type, {})
    return {
        "uuid": str(incubator.uuid),
        "user_id": incubator.user_id,
        "incubator_type": incubator.incubator_type,
        "name": tier.get("name", incubator.incubator_type),
        "tier": incubator.tier,
        "is_permanent": incubator.is_permanent,
        "uses_total": incubator.uses_total,
        "uses_remaining": incubator.uses_remaining,
        "status": incubator.status,
        "current_egg_uuid": str(incubator.current_egg_uuid) if incubator.current_egg_uuid else None,
        "source": incubator.source,
        "acquired_at": incubator.acquired_at.isoformat() if incubator.acquired_at else None,
        "updated_at": incubator.updated_at.isoformat() if incubator.updated_at else None,
        "speed_multiplier": tier.get("speed_multiplier", 1.0),
        "imprint_bonus": tier.get("imprint_bonus", 0.0),
        "rarity_upgrade_chance": tier.get("rarity_upgrade_chance", 0.0),
        "max_owned": tier.get("max_owned"),
    }


def serialize_egg(egg: Egg) -> dict:
    now = _now()
    hatch_ready_at = _aware(egg.hatch_ready_at)
    remaining = None
    if hatch_ready_at is not None:
        remaining = max(0, int((hatch_ready_at - now).total_seconds()))
    return {
        "uuid": str(egg.uuid),
        "user_id": egg.user_id,
        "species": egg.species,
        "rarity": egg.rarity,
        "source": egg.source,
        "pulled_at": egg.pulled_at.isoformat() if egg.pulled_at else None,
        "hatched": egg.hatched,
        "temperature": egg.temperature,
        "stability": egg.stability,
        "incubation_started_at": egg.incubation_started_at.isoformat() if egg.incubation_started_at else None,
        "incubator_uuid": str(egg.incubator_uuid) if egg.incubator_uuid else None,
        "hatch_ready_at": hatch_ready_at.isoformat() if hatch_ready_at else None,
        "applied_speed_multiplier": egg.applied_speed_multiplier,
        "applied_imprint_bonus": egg.applied_imprint_bonus,
        "applied_rarity_upgrade_chance": egg.applied_rarity_upgrade_chance,
        "remaining_seconds": remaining,
        "is_incubating": bool(egg.incubator_uuid and not egg.hatched),
        "is_hatch_ready": bool(
            egg.incubator_uuid and hatch_ready_at is not None and now >= hatch_ready_at and not egg.hatched
        ),
    }


async def ensure_starter_incubator(
    db: AsyncSession,
    user_id: str,
    *,
    commit: bool = True,
) -> UserIncubator:
    """Grant the permanent Hearth Incubator if the user does not already own one."""
    result = await db.execute(
        select(UserIncubator).where(
            UserIncubator.user_id == user_id,
            UserIncubator.incubator_type == STARTER_TYPE,
        )
    )
    existing = result.scalars().first()
    if existing:
        return existing

    now = _now()
    incubator = UserIncubator(
        user_id=user_id,
        incubator_type=STARTER_TYPE,
        tier="starter",
        is_permanent=True,
        uses_total=None,
        uses_remaining=None,
        status="idle",
        current_egg_uuid=None,
        source="starter",
        acquired_at=now,
        updated_at=now,
    )
    db.add(incubator)
    if commit:
        await db.commit()
        await db.refresh(incubator)
    else:
        await db.flush()
    return incubator


async def list_user_incubators(db: AsyncSession, user_id: str) -> list[UserIncubator]:
    await ensure_starter_incubator(db, user_id, commit=True)
    result = await db.execute(
        select(UserIncubator)
        .where(UserIncubator.user_id == user_id)
        .order_by(UserIncubator.acquired_at.asc())
    )
    return list(result.scalars().all())


async def _count_owned(db: AsyncSession, user_id: str, incubator_type: str) -> int:
    result = await db.execute(
        select(func.count())
        .select_from(UserIncubator)
        .where(
            UserIncubator.user_id == user_id,
            UserIncubator.incubator_type == incubator_type,
        )
    )
    return int(result.scalar_one() or 0)


async def purchase_incubator(
    db: AsyncSession,
    user_id: str,
    incubator_type: str,
    quantity: int = 1,
) -> UserIncubator:
    """Buy a purchasable incubator tier and deduct the listed currency."""
    incubators = await purchase_incubators(db, user_id, incubator_type, quantity)
    return incubators[0]


async def purchase_incubators(
    db: AsyncSession,
    user_id: str,
    incubator_type: str,
    quantity: int = 1,
) -> list[UserIncubator]:
    """Buy one or more incubators of a purchasable tier in a single transaction."""
    from app.services.purchase_quantity import normalize_purchase_quantity

    try:
        quantity = normalize_purchase_quantity(quantity)
    except ValueError as exc:
        raise IncubatorError(str(exc), status_code=400) from exc

    tier = get_tier(incubator_type)
    if not tier.get("purchasable"):
        raise IncubatorError("This incubator is not purchasable")

    max_owned = tier.get("max_owned")
    if max_owned is not None:
        owned = await _count_owned(db, user_id, incubator_type)
        if owned + quantity > int(max_owned):
            raise IncubatorError(f"Ownership cap reached ({owned} / {max_owned})")

    currency = tier.get("currency")
    cost = int(tier.get("cost") or 0)
    if currency not in CURRENCY_LABELS or cost <= 0:
        raise IncubatorError("Invalid incubator price")

    from app.services import currency_service

    total_cost = cost * quantity
    sink = f"incubator_{incubator_type}"
    if currency == "dust":
        success, _ = await currency_service.spend_dust(user_id, total_cost, sink, session=db)
    elif currency == "shard":
        success, _ = await currency_service.spend_shards(user_id, total_cost, sink, session=db)
    else:
        success, _ = await currency_service.spend_cuboids(user_id, total_cost, sink, session=db)

    if not success:
        raise IncubatorError(
            f"Insufficient {CURRENCY_LABELS[currency]}",
            status_code=402,
        )

    now = _now()
    uses_total = tier.get("uses_total")
    incubators: list[UserIncubator] = []
    for _ in range(quantity):
        incubator = UserIncubator(
            user_id=user_id,
            incubator_type=incubator_type,
            tier=tier["tier"],
            is_permanent=bool(tier.get("is_permanent")),
            uses_total=uses_total,
            uses_remaining=uses_total,
            status="idle",
            current_egg_uuid=None,
            source="shop",
            acquired_at=now,
            updated_at=now,
        )
        db.add(incubator)
        incubators.append(incubator)
    await db.commit()
    for incubator in incubators:
        await db.refresh(incubator)
    return incubators


def _release_status(incubator: UserIncubator) -> str:
    if incubator.is_permanent:
        return "idle"
    remaining = incubator.uses_remaining
    if remaining is None or remaining > 0:
        return "idle"
    return "spent"


async def release_incubator_for_egg(
    db: AsyncSession,
    egg: Egg,
    *,
    commit: bool = False,
) -> Optional[UserIncubator]:
    """Unlink an egg from its incubator and restore idle or spent status."""
    incubator = None
    if egg.incubator_uuid:
        result = await db.execute(
            select(UserIncubator).where(UserIncubator.uuid == egg.incubator_uuid)
        )
        incubator = result.scalar_one_or_none()
    if incubator is None:
        result = await db.execute(
            select(UserIncubator).where(UserIncubator.current_egg_uuid == egg.uuid)
        )
        incubator = result.scalar_one_or_none()

    egg.incubator_uuid = None
    if incubator is None:
        if commit:
            await db.commit()
        return None

    incubator.current_egg_uuid = None
    incubator.status = _release_status(incubator)
    incubator.updated_at = _now()
    if commit:
        await db.commit()
        await db.refresh(incubator)
    return incubator


async def start_incubation(
    db: AsyncSession,
    user_id: str,
    egg_uuid,
    incubator_uuid,
) -> Egg:
    """Assign an idle incubator to an unhatched egg and start the hatch timer."""
    egg_id = _as_uuid(egg_uuid)
    incubator_id = _as_uuid(incubator_uuid)

    egg_result = await db.execute(
        select(Egg).where(Egg.user_id == user_id, Egg.uuid == egg_id)
    )
    egg = egg_result.scalar_one_or_none()
    if not egg:
        raise IncubatorError("Egg not found", status_code=404)
    if egg.hatched:
        raise IncubatorError("Egg already hatched", status_code=409)
    if egg.incubator_uuid or egg.hatch_ready_at:
        raise IncubatorError("Egg is already incubating")

    incubator_result = await db.execute(
        select(UserIncubator).where(
            UserIncubator.user_id == user_id,
            UserIncubator.uuid == incubator_id,
        )
    )
    incubator = incubator_result.scalar_one_or_none()
    if not incubator:
        raise IncubatorError("Incubator not found", status_code=404)
    if incubator.status != "idle" or incubator.current_egg_uuid:
        raise IncubatorError("Incubator is not available")
    if not incubator.is_permanent:
        remaining = incubator.uses_remaining or 0
        if remaining <= 0:
            raise IncubatorError("Incubator has no uses remaining")
        incubator.uses_remaining = remaining - 1

    tier = get_tier(incubator.incubator_type)
    rarity = (egg.rarity or "common").lower()
    base_seconds = BASE_HATCH_SECONDS.get(rarity, BASE_HATCH_SECONDS["common"])
    speed = float(tier.get("speed_multiplier") or 1.0)
    duration = base_seconds / speed if speed > 0 else base_seconds

    now = _now()
    egg.incubator_uuid = incubator.uuid
    egg.incubation_started_at = now
    egg.hatch_ready_at = now + timedelta(seconds=duration)
    egg.applied_speed_multiplier = speed
    egg.applied_imprint_bonus = float(tier.get("imprint_bonus") or 0.0)
    egg.applied_rarity_upgrade_chance = float(tier.get("rarity_upgrade_chance") or 0.0)

    incubator.status = "incubating"
    incubator.current_egg_uuid = egg.uuid
    incubator.updated_at = now

    await db.commit()
    await db.refresh(egg)
    return egg


def hatch_remaining_seconds(egg: Egg) -> int:
    ready_at = _aware(egg.hatch_ready_at)
    if ready_at is None:
        return 0
    return max(0, int((ready_at - _now()).total_seconds()))


def is_hatch_ready(egg: Egg) -> bool:
    ready_at = _aware(egg.hatch_ready_at)
    return bool(egg.incubator_uuid and ready_at is not None and _now() >= ready_at)
