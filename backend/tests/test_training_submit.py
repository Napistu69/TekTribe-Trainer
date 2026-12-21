"""Training submit response shape, reward persistence, and cooldown ordering."""
from uuid import uuid4

import pytest
import redis.asyncio as redis
from httpx import ASGITransport, AsyncClient
from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.main import app
from app.models import Base, Companion, CurrencyLedger, User
from app.services import session_service
from app.services.currency_service import award_dust
from app.services.training_service import apply_training, calculate_stat_gains


GAME_ID = "sprint_course"
SCORE = 85
DURATION = 45


async def _ensure_schema() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def _create_user(*, with_ledger: bool = True) -> User:
    async with AsyncSessionLocal() as session:
        user = User(
            email=f"train_{uuid4().hex[:10]}@tektribe.test",
            passport_id=f"passport_{uuid4().hex[:10]}",
        )
        session.add(user)
        await session.flush()
        if with_ledger:
            session.add(
                CurrencyLedger(
                    user_id=user.id,
                    dust_balance=0,
                    shard_balance=0,
                    cuboid_balance=0,
                    ele_balance=0,
                    transaction_log=[],
                )
            )
        await session.commit()
        await session.refresh(user)
        return user


async def _create_companion(user_id: str) -> Companion:
    async with AsyncSessionLocal() as session:
        companion = Companion(
            user_id=user_id,
            species="raptor",
            name="Trainee",
            life_stage="juvenile",
            mutated_stats={},
            base_stats={"speed": 10, "drive": 10},
            origin_metadata={},
            color_regions={},
            personality_traits=[],
            behavioral_quirks=[],
        )
        session.add(companion)
        await session.commit()
        await session.refresh(companion)
        return companion


async def _clear_cooldown(companion_uuid: str, game_id: str = GAME_ID) -> None:
    client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        await client.delete(f"training_cooldown:{companion_uuid}:{game_id}")
    finally:
        await client.aclose()


async def _cooldown_value(companion_uuid: str, game_id: str = GAME_ID) -> str | None:
    client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        return await client.get(f"training_cooldown:{companion_uuid}:{game_id}")
    finally:
        await client.aclose()


async def _auth_headers(user_id: str) -> dict[str, str]:
    token = f"train-token-{uuid4().hex}"
    await session_service.create_session(user_id, token)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
async def schema_ready():
    await _ensure_schema()
    # session_service keeps a process-global Redis pool. Recreate it on this
    # test's event loop so later tests do not reuse connections from a closed loop.
    session_service.redis_pool = redis.ConnectionPool.from_url(
        settings.redis_url,
        decode_responses=True,
    )
    yield
    await session_service.redis_pool.disconnect()


@pytest.mark.asyncio
async def test_training_submit_returns_complete_result(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id)
    companion_uuid = str(companion.uuid)
    await _clear_cooldown(companion_uuid)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/training/submit",
            headers=headers,
            json={
                "companion_uuid": companion_uuid,
                "game_id": GAME_ID,
                "score": SCORE,
                "duration_seconds": DURATION,
            },
        )

    assert response.status_code == 200, response.text
    body = response.json()
    expected_gains = calculate_stat_gains(GAME_ID, SCORE)
    assert body["success"] is True
    assert body["companion_uuid"] == companion_uuid
    assert body["game_id"] == GAME_ID
    assert body["score"] == SCORE
    assert body["stat_gains"] == expected_gains
    assert body["imprint_gained"] == 5
    assert body["dust_gained"] == 3
    for field in (
        "success",
        "companion_uuid",
        "game_id",
        "score",
        "stat_gains",
        "imprint_gained",
        "dust_gained",
    ):
        assert field in body


@pytest.mark.asyncio
async def test_consecutive_trainings_persist_stats_and_transaction_log(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id)
    companion_uuid = str(companion.uuid)
    await _clear_cooldown(companion_uuid)
    headers = await _auth_headers(user.id)
    expected_gain = calculate_stat_gains(GAME_ID, SCORE)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        first = await client.post(
            "/api/training/submit",
            headers=headers,
            json={
                "companion_uuid": companion_uuid,
                "game_id": GAME_ID,
                "score": SCORE,
                "duration_seconds": DURATION,
            },
        )
        assert first.status_code == 200, first.text

        await _clear_cooldown(companion_uuid)

        second = await client.post(
            "/api/training/submit",
            headers=headers,
            json={
                "companion_uuid": companion_uuid,
                "game_id": GAME_ID,
                "score": SCORE,
                "duration_seconds": DURATION,
            },
        )
        assert second.status_code == 200, second.text

    async with AsyncSessionLocal() as session:
        stored = await session.get(Companion, companion.uuid)
        assert stored is not None
        for stat, gain in expected_gain.items():
            assert stored.mutated_stats[stat] == pytest.approx(gain * 2)

        ledger = await session.get(CurrencyLedger, user.id)
        assert ledger is not None
        training_entries = [
            entry
            for entry in (ledger.transaction_log or [])
            if entry.get("source") == f"training_{GAME_ID}"
        ]
        assert len(training_entries) == 2
        assert all(entry["currency"] == "dust" for entry in training_entries)
        assert all(entry["amount"] == 3 for entry in training_entries)
        assert ledger.dust_balance == 6


@pytest.mark.asyncio
async def test_missing_currency_ledger_initializes_without_typeerror(schema_ready):
    user = await _create_user(with_ledger=False)

    new_balance = await award_dust(user.id, 4, "training_sprint_course")

    assert new_balance == 4
    async with AsyncSessionLocal() as session:
        ledger = await session.get(CurrencyLedger, user.id)
        assert ledger is not None
        assert ledger.dust_balance == 4
        assert ledger.shard_balance == 0
        assert ledger.cuboid_balance == 0
        assert ledger.ele_balance == 0
        assert isinstance(ledger.transaction_log, list)
        assert len(ledger.transaction_log) == 1
        assert ledger.transaction_log[0]["amount"] == 4
        assert ledger.transaction_log[0]["source"] == "training_sprint_course"


@pytest.mark.asyncio
async def test_cooldown_set_only_after_successful_commit(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id)
    companion_uuid = str(companion.uuid)
    await _clear_cooldown(companion_uuid)

    async with AsyncSessionLocal() as session:
        async def fail_commit():
            raise RuntimeError("commit failed")

        session.commit = fail_commit  # type: ignore[method-assign]
        with pytest.raises(RuntimeError, match="commit failed"):
            await apply_training(
                session,
                user.id,
                companion_uuid,
                GAME_ID,
                SCORE,
                DURATION,
            )

    assert await _cooldown_value(companion_uuid) is None

    await _clear_cooldown(companion_uuid)
    async with AsyncSessionLocal() as session:
        result = await apply_training(
            session,
            user.id,
            companion_uuid,
            GAME_ID,
            SCORE,
            DURATION,
        )

    assert result["dust_earned"] == 3
    assert await _cooldown_value(companion_uuid) is not None
