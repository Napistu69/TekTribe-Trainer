"""Camp expedition party rules: adults only, unique members, 2 parties per map, care lock."""
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
import redis.asyncio as redis
from httpx import ASGITransport, AsyncClient

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.main import app
from app.models import Base, CareState, Companion, CurrencyLedger, Expedition, User
from app.services import session_service


async def _ensure_schema() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def _create_user() -> User:
    async with AsyncSessionLocal() as session:
        user = User(
            email=f"party_{uuid4().hex[:10]}@tektribe.test",
            passport_id=f"passport_{uuid4().hex[:10]}",
        )
        session.add(user)
        await session.flush()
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


async def _create_companion(
    user_id: str,
    *,
    species: str = "raptor",
    current_state: str = "resting",
    maturation_progress: float = 1.0,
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
    token = f"party-token-{uuid4().hex}"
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


async def _companion_state(companion_uuid) -> str | None:
    async with AsyncSessionLocal() as session:
        companion = await session.get(Companion, companion_uuid)
        return None if companion is None else companion.current_state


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
async def test_dispatch_rejects_non_adult_companion(schema_ready):
    user = await _create_user()
    juvenile = await _create_companion(user.id, maturation_progress=0.4)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await _dispatch(client, headers, [str(juvenile.uuid)], "verdant_hollow")

    assert response.status_code == 400, response.text
    assert "adult" in response.json()["detail"].lower()
    assert await _companion_state(juvenile.uuid) == "resting"


@pytest.mark.asyncio
async def test_dispatch_rejects_duplicate_companion_in_party(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await _dispatch(
            client,
            headers,
            [str(companion.uuid), str(companion.uuid)],
            "verdant_hollow",
        )

    assert response.status_code == 400, response.text
    assert "duplicate" in response.json()["detail"].lower()
    assert await _companion_state(companion.uuid) == "resting"


@pytest.mark.asyncio
async def test_second_party_on_same_map_is_allowed(schema_ready):
    user = await _create_user()
    first = await _create_companion(user.id, species="raptor")
    second = await _create_companion(user.id, species="dodo")
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        first_dispatch = await _dispatch(client, headers, [str(first.uuid)], "verdant_hollow")
        second_dispatch = await _dispatch(client, headers, [str(second.uuid)], "verdant_hollow")

    assert first_dispatch.status_code == 200, first_dispatch.text
    assert second_dispatch.status_code == 200, second_dispatch.text
    assert await _companion_state(first.uuid) == "on_expedition"
    assert await _companion_state(second.uuid) == "on_expedition"


@pytest.mark.asyncio
async def test_third_party_on_same_map_returns_400(schema_ready):
    user = await _create_user()
    first = await _create_companion(user.id, species="raptor")
    second = await _create_companion(user.id, species="dodo")
    third = await _create_companion(user.id, species="trike")
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        assert (await _dispatch(client, headers, [str(first.uuid)], "verdant_hollow")).status_code == 200
        assert (await _dispatch(client, headers, [str(second.uuid)], "verdant_hollow")).status_code == 200
        response = await _dispatch(client, headers, [str(third.uuid)], "verdant_hollow")

    assert response.status_code == 400, response.text
    detail = response.json()["detail"].lower()
    assert "2" in detail
    assert "map" in detail
    assert await _companion_state(third.uuid) == "resting"


@pytest.mark.asyncio
async def test_party_on_different_map_allowed_when_another_map_is_full(schema_ready):
    user = await _create_user()
    first = await _create_companion(user.id, species="raptor")
    second = await _create_companion(user.id, species="dodo")
    third = await _create_companion(user.id, species="trike")
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        assert (await _dispatch(client, headers, [str(first.uuid)], "verdant_hollow")).status_code == 200
        assert (await _dispatch(client, headers, [str(second.uuid)], "verdant_hollow")).status_code == 200
        other_map = await _dispatch(client, headers, [str(third.uuid)], "mirelands")
        progress = await client.get("/api/biomes/progress", headers=headers)

    assert other_map.status_code == 200, other_map.text
    assert await _companion_state(third.uuid) == "on_expedition"
    assert progress.status_code == 200, progress.text
    counts = progress.json()["active_parties_by_biome"]
    assert counts["verdant_hollow"] == 2
    assert counts["mirelands"] == 1
    assert progress.json()["max_parties_per_biome"] == 2


@pytest.mark.asyncio
async def test_returned_uncollected_party_counts_toward_map_cap(schema_ready):
    user = await _create_user()
    first = await _create_companion(user.id, species="raptor")
    second = await _create_companion(user.id, species="dodo")
    third = await _create_companion(user.id, species="trike")
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        first_dispatch = await _dispatch(client, headers, [str(first.uuid)], "verdant_hollow")
        second_dispatch = await _dispatch(client, headers, [str(second.uuid)], "verdant_hollow")
        assert first_dispatch.status_code == 200, first_dispatch.text
        assert second_dispatch.status_code == 200, second_dispatch.text

        await _mark_returned(first_dispatch.json()["uuid"])
        await _mark_returned(second_dispatch.json()["uuid"])

        blocked = await _dispatch(client, headers, [str(third.uuid)], "verdant_hollow")

    assert blocked.status_code == 400, blocked.text
    assert "2" in blocked.json()["detail"]
    assert await _companion_state(third.uuid) == "resting"
    assert await _companion_state(first.uuid) == "on_expedition"


@pytest.mark.asyncio
async def test_care_action_rejected_while_on_expedition(schema_ready):
    user = await _create_user()
    companion = await _create_companion(user.id)
    headers = await _auth_headers(user.id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        dispatched = await _dispatch(client, headers, [str(companion.uuid)], "verdant_hollow")
        assert dispatched.status_code == 200, dispatched.text
        response = await client.post(
            f"/api/care/{companion.uuid}/feed",
            headers=headers,
        )

    assert response.status_code == 400, response.text
    assert "expedition" in response.json()["detail"].lower()
    assert await _companion_state(companion.uuid) == "on_expedition"
