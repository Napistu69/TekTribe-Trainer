"""User service — handles user creation and retrieval."""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import CurrencyLedger, LockdownState, User
from app.core.database import AsyncSessionLocal


async def get_user_by_id(user_id: str) -> Optional[User]:
    """Fetch a user by ID."""
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(User).where(User.id == user_id)
        )
        return result.scalar_one_or_none()


async def get_user_by_email(email: str) -> Optional[User]:
    """Fetch a user by email."""
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(User).where(User.email == email)
        )
        return result.scalar_one_or_none()


async def get_user_by_passport_id(passport_id: str) -> Optional[User]:
    """Fetch a user by legacy Immutable Passport ID."""
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(User).where(User.passport_id == passport_id)
        )
        return result.scalar_one_or_none()


async def get_user_by_tektribe_id(db: AsyncSession, tektribe_id: str) -> Optional[User]:
    """Fetch a user by stable TekTribe Passkey account ID."""
    result = await db.execute(select(User).where(User.tektribe_id == tektribe_id))
    return result.scalar_one_or_none()


async def _provision_new_user(db: AsyncSession, user: User) -> User:
    """Attach lockdown, ledger, and starter incubator rows to a flushed user."""
    lockdown = LockdownState(
        user_id=user.id,
        started_at=datetime.now(timezone.utc),
        care_actions_completed=0,
        min_imprint_achieved=0,
        is_active=True,
    )
    db.add(lockdown)

    ledger = CurrencyLedger(
        user_id=user.id,
        dust_balance=0,
        shard_balance=0,
        cuboid_balance=0,
        ele_balance=0,
    )
    db.add(ledger)

    from app.services.incubator_service import ensure_starter_incubator
    await ensure_starter_incubator(db, user.id, commit=False)

    await db.commit()
    await db.refresh(user)
    return user


async def create_user(
    db: AsyncSession,
    email: str,
    passport_id: str,
    wallet_address: str,
) -> User:
    """Create a new user with initial state.
    
    Creates:
    - User record
    - LockdownState (active)
    - CurrencyLedger (all balances 0)
    """
    user = User(
        email=email,
        passport_id=passport_id,
        created_at=datetime.now(timezone.utc),
        lockdown_graduated=False,
        lockdown_started_at=datetime.now(timezone.utc),
        care_action_count=0,
        egg_pull_count_today=0,
    )
    db.add(user)
    await db.flush()  # Get the user ID
    return await _provision_new_user(db, user)


async def get_or_create_user(
    db: AsyncSession,
    email: str,
    passport_id: str,
    wallet_address: str,
) -> tuple[User, bool]:
    """Get existing user or create a new one.
    
    Returns:
        Tuple of (user, is_new_user)
    """
    # Check by passport_id first
    user = await get_user_by_passport_id(passport_id)
    if user:
        return user, False

    # Check by email
    user = await get_user_by_email(email)
    if user:
        return user, False

    # Create new user
    user = await create_user(db, email, passport_id, wallet_address)
    return user, True


async def get_or_create_passkey_user(
    db: AsyncSession,
    *,
    tektribe_id: str,
    passkey_credential_id: Optional[str] = None,
    passkey_pubkey: Optional[str] = None,
    display_name: Optional[str] = None,
) -> tuple[User, bool]:
    """Get or create a passkey-only Trainer account keyed by tektribe_id."""
    user = await get_user_by_tektribe_id(db, tektribe_id)
    if user:
        changed = False
        if passkey_credential_id and user.passkey_credential_id != passkey_credential_id:
            user.passkey_credential_id = passkey_credential_id
            changed = True
        if passkey_pubkey and user.passkey_pubkey != passkey_pubkey:
            user.passkey_pubkey = passkey_pubkey
            changed = True
        if display_name is not None and user.display_name != display_name:
            user.display_name = display_name
            changed = True
        if changed:
            await db.commit()
            await db.refresh(user)
        return user, False

    user = User(
        email=None,
        passport_id=None,
        tektribe_id=tektribe_id,
        passkey_credential_id=passkey_credential_id,
        passkey_pubkey=passkey_pubkey,
        display_name=display_name,
        created_at=datetime.now(timezone.utc),
        lockdown_graduated=False,
        lockdown_started_at=datetime.now(timezone.utc),
        care_action_count=0,
        egg_pull_count_today=0,
    )
    db.add(user)
    await db.flush()
    user = await _provision_new_user(db, user)
    return user, True
