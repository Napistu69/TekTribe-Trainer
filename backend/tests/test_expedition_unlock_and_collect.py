"""Regression tests for biome unlock dispatch and stuck expedition collect."""
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
import redis.asyncio as redis
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.main import app
from app.models import Base, CareState, Companion, CurrencyLedger, Expedition, User
from app.services import session_service


async def _ensure_schema() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def _create_user(*, dust: int = 0, transaction_log: list | None = None) -> User:
    async with AsyncSessionLocal() as session:
        user = User(
            email=f"exp_{uuid4().hex[:10]}@tektribe.test",
            passport_id=f"passport_{uuid4().hex[:10]}",
        )
        session.add(user)
        await session.flush()
        session.add(
            CurrencyLedger(
                user_id=user.id,
                dust_balance=dust,
                shard_balance=0,
                cuboid_balance=0,
                ele_balance=0,
                transaction_log=transaction_log or [],
            )
        )
        await session.commit()
        await session.refresh(user)
        return user


async def _create_companion(
    user_id: str,
    *,
    species: str = "raptor",
    current_state: str = "resting",
    maturation_progress: float = 0.0,
    health_status: float = 1.0,
) -> Companion:
    async with AsyncSessionLocal() as session:
        companion = Companion(
            user_id=user_id,
            species=species,
            name="Scout",
            life_stage="adult" if maturation_progress >= 1.0 else "juvenile",
            maturation_progress=maturation_progress,
            imprint_level=20,
            current_state=current_state,
            health_status=health_status,
            mutated_stats={},
            base_stats={},
            origin_metadata={},
            color_regions={},
            personality_traits=[],
            behavioral_quirks=[],
        )
        session.add(companion)
        await session.flush()
        session.add(
            CareState(
                companion_uuid=companion.uuid,
                hunger=1.0,
                energy=1.0,
                morale=1.0,
                cleanliness=1.0,
            )
        )
        await session.commit()
        await session.refresh(companion)
        return companion


async def _auth_headers(user_id: str) -> dict[str, str]:
    token = f"exp-token-{uuid4().hex}"
    await session_service.create_session(user_id, token)
    return {"Authorization": f"Bearer {token}"}


async def _dispatch(client: AsyncClient, headers: dict, companion_uuids: list[str], biome: str):
    return await client.post(
        "/api/expeditions/dispatch",
        headers=headers,
        json={
            "companion_uuids": companion_uuids,
            "biome_zone": biome,
            "duration_hours": "2h",
        },
    )


async def _mark_returned(expedition_uuid: str) -> None:
    async with AsyncSessionLocal() as session:
        expedition = await session.get(Expedition, expedition_uuid)
        assert expedition is not None
        expedition.returns_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        await session.commit()


async def _delete_companion(companion_uuid) -> None:
    async with AsyncSessionLocal() as session:
        care_state = await session.get(CareState, companion_uuid)
        if care_state is not None:
            await session.delete(care_state)
        companion = await session.get(Companion, companion_uuid)
        if companion is not None:
            await session.delete(companion)
        await session.commit()


async def _companion_state(companion_uuid) -> str | None:
    async with AsyncSessionLocal() as session:
        companion = await session.get(Companion, companion_uuid)
        return None if companion is None else companion.current_state


async def _expedition_status(expedition_uuid: str) -> str:
    async with AsyncSessionLocal() as session:
        expedition = await session.get(Expedition, expedition_uuid)
        assert expedition is not None
        return expedition.status


async def _dust_balance(user_id: str) -> int:
    async with AsyncSessionLocal() as session:
        ledger = await session.get(CurrencyLedger, user_id)
        assert ledger is not None
        return ledger.dust_balance or 0


@pytest.fixture
async def schema_ready():
    await _ensure_schema()
    session_service.redis_pool = redis.ConnectionPool.from_url(
        settings.redis_url,
        decode_responses=True,
    )
    yield
    await session_service.redis_pool.disconnect()


@pytest.mark.asyncio
async def test_dispatch_mirelands_succeeds_when_adult_companion_present(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id, maturation_progress=1.0)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await _dispatch(client, headers, [str(companion.uuid)], "mirelands")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["biome_zone"] == "mirelands"
    assert body["status"] == "dispatched"
    assert str(companion.uuid) in body["companion_uuids"]
    assert await _companion_state(companion.uuid) == "on_expedition"


@pytest.mark.asyncio
async def test_dispatch_stonecrest_succeeds_when_dust_spent(schema_ready):
    user = await _create_user(
        transaction_log=[
            {
                "type": "spend",
                "currency": "dust",
                "amount": 1000,
                "sink": "test_unlock",
            }
        ]
    )
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await _dispatch(client, headers, [str(companion.uuid)], "stonecrest")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["biome_zone"] == "stonecrest"
    assert body["status"] == "dispatched"
    assert await _companion_state(companion.uuid) == "on_expedition"


@pytest.mark.asyncio
async def test_dispatch_locked_biome_returns_400(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id, maturation_progress=0.2)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        mirelands = await _dispatch(client, headers, [str(companion.uuid)], "mirelands")
        stonecrest = await _dispatch(client, headers, [str(companion.uuid)], "stonecrest")
        emberfall = await _dispatch(client, headers, [str(companion.uuid)], "emberfall")

    assert mirelands.status_code == 400, mirelands.text
    assert stonecrest.status_code == 400, stonecrest.text
    assert emberfall.status_code == 400, emberfall.text
    assert await _companion_state(companion.uuid) == "resting"


@pytest.mark.asyncio
async def test_release_on_expedition_companion_returns_400(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id, current_state="on_expedition")
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            f"/api/companions/{companion.uuid}/release",
            headers=headers,
        )

    assert response.status_code == 400, response.text
    assert "expedition" in response.json()["detail"].lower()
    assert await _companion_state(companion.uuid) == "on_expedition"


@pytest.mark.asyncio
async def test_collect_succeeds_when_one_companion_was_deleted(schema_ready):
    user = await _create_user()
    remaining = await _create_companion(user.id, species="raptor")
    deleted = await _create_companion(user.id, species="dodo")
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        dispatched = await _dispatch(
            client,
            headers,
            [str(remaining.uuid), str(deleted.uuid)],
            "verdant_hollow",
        )
        assert dispatched.status_code == 200, dispatched.text
        expedition_uuid = dispatched.json()["uuid"]

        await _delete_companion(deleted.uuid)
        await _mark_returned(expedition_uuid)

        response = await client.post(
            f"/api/expeditions/{expedition_uuid}/collect",
            headers=headers,
        )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total_dust_gained"] > 0
    assert len(body["companion_results"]) == 1
    assert body["companion_results"][0]["companion_uuid"] == str(remaining.uuid)
    assert await _companion_state(remaining.uuid) == "resting"
    assert await _expedition_status(expedition_uuid) == "completed"
    assert await _dust_balance(user.id) == body["total_dust_gained"]


@pytest.mark.asyncio
async def test_collect_succeeds_when_all_companions_were_deleted(schema_ready):
    user = await _create_user()
    first = await _create_companion(user.id, species="raptor")
    second = await _create_companion(user.id, species="dodo")
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        dispatched = await _dispatch(
            client,
            headers,
            [str(first.uuid), str(second.uuid)],
            "verdant_hollow",
        )
        assert dispatched.status_code == 200, dispatched.text
        expedition_uuid = dispatched.json()["uuid"]

        await _delete_companion(first.uuid)
        await _delete_companion(second.uuid)
        await _mark_returned(expedition_uuid)

        response = await client.post(
            f"/api/expeditions/{expedition_uuid}/collect",
            headers=headers,
        )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["companion_results"] == []
    assert await _expedition_status(expedition_uuid) == "completed"


@pytest.mark.asyncio
async def test_collect_tolerates_string_expedition_result(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        dispatched = await _dispatch(client, headers, [str(companion.uuid)], "verdant_hollow")
        assert dispatched.status_code == 200, dispatched.text
        expedition_uuid = dispatched.json()["uuid"]

        async with AsyncSessionLocal() as session:
            payload = (
                '{"companion_uuids": ["%s"], "companion_results": []}' % companion.uuid
            )
            await session.execute(
                text("UPDATE expeditions SET result = to_jsonb(CAST(:payload AS text)) WHERE uuid = :uuid"),
                {"payload": payload, "uuid": expedition_uuid},
            )
            await session.commit()

        await _mark_returned(expedition_uuid)
        response = await client.post(
            f"/api/expeditions/{expedition_uuid}/collect",
            headers=headers,
        )

    assert response.status_code == 200, response.text
    assert await _companion_state(companion.uuid) == "resting"
    assert await _expedition_status(expedition_uuid) == "completed"
