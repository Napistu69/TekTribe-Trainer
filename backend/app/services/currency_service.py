"""Currency service — handles awarding and spending currency."""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.core.database import AsyncSessionLocal
from app.models import CurrencyLedger


def _new_ledger(user_id: str) -> CurrencyLedger:
    """Create a ledger with explicit zero balances so += never sees None."""
    return CurrencyLedger(
        user_id=user_id,
        dust_balance=0,
        shard_balance=0,
        cuboid_balance=0,
        ele_balance=0,
        transaction_log=[],
    )


def _append_transaction(ledger: CurrencyLedger, entry: dict) -> None:
    """Assign a fresh transaction_log list so JSONB changes persist."""
    log = list(ledger.transaction_log or [])
    log.append(entry)
    ledger.transaction_log = log
    flag_modified(ledger, "transaction_log")


async def get_balance(user_id: str) -> Optional[CurrencyLedger]:
    """Get a user's currency balance."""
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(CurrencyLedger).where(CurrencyLedger.user_id == user_id)
        )
        return result.scalar_one_or_none()


async def award_dust_in_session(
    db: AsyncSession,
    user_id: str,
    amount: int,
    source: str,
) -> int:
    """Add Dust on the caller's session without committing.

    Locks an existing ledger with FOR UPDATE. A missing ledger is created at
    zero first, matching award_dust, so the balance increment never sees None.
    The caller commits this write together with any related rows.
    """
    result = await db.execute(
        select(CurrencyLedger)
        .where(CurrencyLedger.user_id == user_id)
        .with_for_update()
    )
    ledger = result.scalar_one_or_none()
    if ledger is None:
        ledger = _new_ledger(user_id)
        db.add(ledger)
        await db.flush()

    ledger.dust_balance = (ledger.dust_balance or 0) + amount
    ledger.updated_at = datetime.now(timezone.utc)
    _append_transaction(ledger, {
        "type": "award",
        "currency": "dust",
        "amount": amount,
        "source": source,
        "timestamp": str(datetime.now(timezone.utc)),
    })
    return ledger.dust_balance


async def award_dust(user_id: str, amount: int, source: str) -> int:
    """Award Dust to a user. Returns new balance."""
    async with AsyncSessionLocal() as session:
        balance = await award_dust_in_session(session, user_id, amount, source)
        await session.commit()
        return balance


async def award_shards_in_session(
    db: AsyncSession,
    user_id: str,
    amount: int,
    source: str,
) -> int:
    """Add Shards on the caller's session without committing."""
    result = await db.execute(
        select(CurrencyLedger)
        .where(CurrencyLedger.user_id == user_id)
        .with_for_update()
    )
    ledger = result.scalar_one_or_none()
    if ledger is None:
        ledger = _new_ledger(user_id)
        db.add(ledger)
        await db.flush()

    ledger.shard_balance = (ledger.shard_balance or 0) + amount
    ledger.updated_at = datetime.now(timezone.utc)
    _append_transaction(ledger, {
        "type": "award",
        "currency": "shard",
        "amount": amount,
        "source": source,
        "timestamp": str(datetime.now(timezone.utc)),
    })
    return ledger.shard_balance


async def award_shards(user_id: str, amount: int, source: str) -> int:
    """Award Shards to a user. Returns new balance."""
    async with AsyncSessionLocal() as session:
        balance = await award_shards_in_session(session, user_id, amount, source)
        await session.commit()
        return balance


async def award_cuboids_in_session(
    db: AsyncSession,
    user_id: str,
    amount: int,
    source: str,
) -> int:
    """Add Tek (cuboid ledger) on the caller's session without committing."""
    result = await db.execute(
        select(CurrencyLedger)
        .where(CurrencyLedger.user_id == user_id)
        .with_for_update()
    )
    ledger = result.scalar_one_or_none()
    if ledger is None:
        ledger = _new_ledger(user_id)
        db.add(ledger)
        await db.flush()

    ledger.cuboid_balance = (ledger.cuboid_balance or 0) + amount
    ledger.updated_at = datetime.now(timezone.utc)
    _append_transaction(ledger, {
        "type": "award",
        "currency": "cuboid",
        "amount": amount,
        "source": source,
        "timestamp": str(datetime.now(timezone.utc)),
    })
    return ledger.cuboid_balance


async def award_cuboids(user_id: str, amount: int, source: str) -> int:
    """Award Tek (cuboid ledger) to a user. Returns new balance."""
    async with AsyncSessionLocal() as session:
        balance = await award_cuboids_in_session(session, user_id, amount, source)
        await session.commit()
        return balance


async def spend_dust(
    user_id: str,
    amount: int,
    sink: str,
    session: Optional[AsyncSession] = None,
) -> tuple[bool, int]:
    """Spend Dust. Returns (success, new_balance).

    When ``session`` is provided, the deduction and transaction_log append
    stay uncommitted on that session so the caller can commit them together
    with related writes (for example an inventory upsert).
    """

    async def _spend(active: AsyncSession, *, commit: bool) -> tuple[bool, int]:
        result = await active.execute(
            select(CurrencyLedger)
            .where(CurrencyLedger.user_id == user_id)
            .with_for_update()
        )
        ledger = result.scalar_one_or_none()
        balance = (ledger.dust_balance or 0) if ledger else 0
        if not ledger or balance < amount:
            return False, balance

        ledger.dust_balance = balance - amount
        ledger.updated_at = datetime.now(timezone.utc)
        _append_transaction(ledger, {
            "type": "spend",
            "currency": "dust",
            "amount": amount,
            "sink": sink,
            "timestamp": str(datetime.now(timezone.utc)),
        })
        if commit:
            await active.commit()
        return True, ledger.dust_balance

    if session is not None:
        return await _spend(session, commit=False)

    async with AsyncSessionLocal() as own:
        return await _spend(own, commit=True)


async def spend_shards(
    user_id: str,
    amount: int,
    sink: str,
    session: Optional[AsyncSession] = None,
) -> tuple[bool, int]:
    """Spend Shards. Returns (success, new_balance)."""

    async def _spend(active: AsyncSession, *, commit: bool) -> tuple[bool, int]:
        result = await active.execute(
            select(CurrencyLedger)
            .where(CurrencyLedger.user_id == user_id)
            .with_for_update()
        )
        ledger = result.scalar_one_or_none()
        balance = (ledger.shard_balance or 0) if ledger else 0
        if not ledger or balance < amount:
            return False, balance

        ledger.shard_balance = balance - amount
        ledger.updated_at = datetime.now(timezone.utc)
        _append_transaction(ledger, {
            "type": "spend",
            "currency": "shard",
            "amount": amount,
            "sink": sink,
            "timestamp": str(datetime.now(timezone.utc)),
        })
        if commit:
            await active.commit()
        return True, ledger.shard_balance

    if session is not None:
        return await _spend(session, commit=False)

    async with AsyncSessionLocal() as own:
        return await _spend(own, commit=True)


async def spend_cuboids(
    user_id: str,
    amount: int,
    sink: str,
    session: Optional[AsyncSession] = None,
) -> tuple[bool, int]:
    """Spend Tek (cuboid ledger). Returns (success, new_balance)."""

    async def _spend(active: AsyncSession, *, commit: bool) -> tuple[bool, int]:
        result = await active.execute(
            select(CurrencyLedger)
            .where(CurrencyLedger.user_id == user_id)
            .with_for_update()
        )
        ledger = result.scalar_one_or_none()
        balance = (ledger.cuboid_balance or 0) if ledger else 0
        if not ledger or balance < amount:
            return False, balance

        ledger.cuboid_balance = balance - amount
        ledger.updated_at = datetime.now(timezone.utc)
        _append_transaction(ledger, {
            "type": "spend",
            "currency": "cuboid",
            "amount": amount,
            "sink": sink,
            "timestamp": str(datetime.now(timezone.utc)),
        })
        if commit:
            await active.commit()
        return True, ledger.cuboid_balance

    if session is not None:
        return await _spend(session, commit=False)

    async with AsyncSessionLocal() as own:
        return await _spend(own, commit=True)


async def get_transaction_history(user_id: str, limit: int = 50) -> list[dict]:
    """Get recent transaction history for a user."""
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(CurrencyLedger).where(CurrencyLedger.user_id == user_id)
        )
        ledger = result.scalar_one_or_none()
        if not ledger:
            return []
        
        # Return most recent transactions
        return ledger.transaction_log[-limit:][::-1]


async def apply_shop_effect(db: AsyncSession, user_id: str, companion_uuid: str, item: dict) -> dict:
    """Apply a shop item's effect."""
    from app.models import Companion, CareState
    
    effect = item.get("effect", {})
    effect_type = effect.get("type")
    
    if effect_type == "care":
        # Apply care action
        result = await db.execute(
            select(CareState).where(CareState.companion_uuid == companion_uuid)
        )
        care_state = result.scalar_one_or_none()
        if care_state:
            action = effect.get("action")
            value = effect.get("value", 0)
            if action == "feed":
                care_state.hunger = min(1.0, care_state.hunger + value)
            return {"type": "care", "action": action, "applied": True}
    
    elif effect_type == "heal":
        # Heal companion
        result = await db.execute(
            select(Companion).where(Companion.uuid == companion_uuid, Companion.user_id == user_id)
        )
        companion = result.scalar_one_or_none()
        if companion:
            companion.health_status = min(1.0, companion.health_status + effect.get("value", 0))
            await db.commit()
            return {"type": "heal", "value": effect.get("value"), "applied": True}
    
    elif effect_type == "care_all":
        # Restore all meters
        result = await db.execute(
            select(CareState).where(CareState.companion_uuid == companion_uuid)
        )
        care_state = result.scalar_one_or_none()
        if care_state:
            value = effect.get("value", 0.7)
            care_state.hunger = value
            care_state.energy = value
            care_state.morale = value
            care_state.cleanliness = value
            await db.commit()
            return {"type": "care_all", "value": value, "applied": True}
    
    elif effect_type == "incubation_boost":
        # Boost incubation — handled by egg service
        return {"type": "incubation_boost", "value": effect.get("value"), "applied": True}
    
    return {"type": "unknown", "applied": False}
