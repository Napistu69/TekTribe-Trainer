"""Forge options, two-way refining rates, ledger persistence, and auth."""
from uuid import uuid4

import pytest
import redis.asyncio as redis
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.main import app
from app.models import Base, CurrencyLedger, User
from app.services import session_service


EXPECTED_OPTIONS = [
    {
        "id": "dust_to_shard",
        "direction": "up",
        "label": "Dust → Shard",
        "input_currency": "dust",
        "input_amount": 100,
        "output_currency": "shard",
        "output_amount": 10,
    },
    {
        "id": "shard_to_dust",
        "direction": "down",
        "label": "Shard → Dust",
        "input_currency": "shard",
        "input_amount": 10,
        "output_currency": "dust",
        "output_amount": 100,
    },
    {
        "id": "shard_to_cuboid",
        "direction": "up",
        "label": "Shard → Cuboid",
        "input_currency": "shard",
        "input_amount": 100,
        "output_currency": "cuboid",
        "output_amount": 10,
    },
    {
        "id": "cuboid_to_shard",
        "direction": "down",
        "label": "Cuboid → Shard",
        "input_currency": "cuboid",
        "input_amount": 10,
        "output_currency": "shard",
        "output_amount": 100,
    },
    {
        "id": "cuboid_to_ele",
        "direction": "up",
        "label": "Cuboid → $ELE",
        "input_currency": "cuboid",
        "input_amount": 10,
        "output_currency": "ele",
        "output_amount": 1,
    },
]


async def _ensure_schema() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def _create_user(
    *,
    with_ledger: bool = True,
    dust: int = 0,
    shard: int = 0,
    cuboid: int = 0,
    ele: int = 0,
) -> User:
    async with AsyncSessionLocal() as session:
        user = User(
            email=f"forge_{uuid4().hex[:10]}@tektribe.test",
            passport_id=f"passport_{uuid4().hex[:10]}",
        )
        session.add(user)
        await session.flush()
        if with_ledger:
            session.add(
                CurrencyLedger(
                    user_id=user.id,
                    dust_balance=dust,
                    shard_balance=shard,
                    cuboid_balance=cuboid,
                    ele_balance=ele,
                    transaction_log=[],
                )
            )
        await session.commit()
        await session.refresh(user)
        return user


async def _auth_headers(user_id: str) -> dict[str, str]:
    token = f"forge-token-{uuid4().hex}"
    await session_service.create_session(user_id, token)
    return {"Authorization": f"Bearer {token}"}


async def _ledger(user_id: str) -> CurrencyLedger | None:
    """Re-read the ledger in a fresh session so JSONB persistence is proven."""
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(CurrencyLedger).where(CurrencyLedger.user_id == user_id)
        )
        return result.scalar_one_or_none()


def _balances(ledger: CurrencyLedger) -> dict[str, int]:
    return {
        "dust": ledger.dust_balance,
        "shard": ledger.shard_balance,
        "cuboid": ledger.cuboid_balance,
        "ele": ledger.ele_balance,
    }


@pytest.fixture
async def schema_ready():
    await _ensure_schema()
    session_service.redis_pool = redis.ConnectionPool.from_url(
        settings.redis_url,
        decode_responses=True,
    )
    yield
    await session_service.redis_pool.disconnect()


async def _client():
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


@pytest.mark.asyncio
async def test_forge_options_return_five_symmetrical_rates(schema_ready):
    async with await _client() as client:
        response = await client.get("/api/forge/options")

    assert response.status_code == 200, response.text
    body = response.json()
    assert body == EXPECTED_OPTIONS
    assert (body[0]["input_amount"], body[0]["output_amount"]) == (100, 10)
    assert body[0]["input_currency"] == "dust" and body[0]["output_currency"] == "shard"
    assert (body[1]["input_amount"], body[1]["output_amount"]) == (10, 100)
    assert body[1]["input_currency"] == "shard" and body[1]["output_currency"] == "dust"
    assert (body[2]["input_amount"], body[2]["output_amount"]) == (100, 10)
    assert body[2]["input_currency"] == "shard" and body[2]["output_currency"] == "cuboid"
    assert (body[3]["input_amount"], body[3]["output_amount"]) == (10, 100)
    assert body[3]["input_currency"] == "cuboid" and body[3]["output_currency"] == "shard"
    assert (body[4]["input_amount"], body[4]["output_amount"]) == (10, 1)
    assert body[4]["input_currency"] == "cuboid" and body[4]["output_currency"] == "ele"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("refinement_type", "times", "start", "expected", "entry_type"),
    [
        (
            "dust_to_shard",
            1,
            {"dust": 100, "shard": 0, "cuboid": 0, "ele": 0},
            {"dust": 0, "shard": 10, "cuboid": 0, "ele": 0},
            "refine",
        ),
        (
            "dust_to_shard",
            3,
            {"dust": 350, "shard": 1, "cuboid": 0, "ele": 0},
            {"dust": 50, "shard": 31, "cuboid": 0, "ele": 0},
            "refine",
        ),
        (
            "shard_to_dust",
            1,
            {"dust": 5, "shard": 10, "cuboid": 0, "ele": 0},
            {"dust": 105, "shard": 0, "cuboid": 0, "ele": 0},
            "unrefine",
        ),
        (
            "shard_to_dust",
            2,
            {"dust": 0, "shard": 25, "cuboid": 0, "ele": 0},
            {"dust": 200, "shard": 5, "cuboid": 0, "ele": 0},
            "unrefine",
        ),
        (
            "shard_to_cuboid",
            1,
            {"dust": 0, "shard": 100, "cuboid": 0, "ele": 0},
            {"dust": 0, "shard": 0, "cuboid": 10, "ele": 0},
            "refine",
        ),
        (
            "shard_to_cuboid",
            2,
            {"dust": 0, "shard": 250, "cuboid": 1, "ele": 0},
            {"dust": 0, "shard": 50, "cuboid": 21, "ele": 0},
            "refine",
        ),
        (
            "cuboid_to_shard",
            1,
            {"dust": 0, "shard": 0, "cuboid": 10, "ele": 0},
            {"dust": 0, "shard": 100, "cuboid": 0, "ele": 0},
            "unrefine",
        ),
        (
            "cuboid_to_shard",
            4,
            {"dust": 0, "shard": 3, "cuboid": 40, "ele": 0},
            {"dust": 0, "shard": 403, "cuboid": 0, "ele": 0},
            "unrefine",
        ),
        (
            "cuboid_to_ele",
            1,
            {"dust": 0, "shard": 0, "cuboid": 10, "ele": 2},
            {"dust": 0, "shard": 0, "cuboid": 0, "ele": 3},
            "refine",
        ),
        (
            "cuboid_to_ele",
            5,
            {"dust": 0, "shard": 0, "cuboid": 60, "ele": 0},
            {"dust": 0, "shard": 0, "cuboid": 10, "ele": 5},
            "refine",
        ),
    ],
)
async def test_refine_updates_balances_and_persists_transaction_log(
    schema_ready,
    refinement_type,
    times,
    start,
    expected,
    entry_type,
):
    user = await _create_user(**start)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.post(
            "/api/forge/refine",
            headers=headers,
            json={"refinement_type": refinement_type, "times": times},
        )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["success"] is True
    assert body["refinement_type"] == refinement_type
    assert body["times"] == times
    assert body["new_balances"] == expected

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert _balances(ledger) == expected
    assert isinstance(ledger.transaction_log, list)
    assert len(ledger.transaction_log) == 1
    entry = ledger.transaction_log[0]
    option = next(item for item in EXPECTED_OPTIONS if item["id"] == refinement_type)
    assert entry["type"] == entry_type
    assert entry["refinement_type"] == refinement_type
    assert entry["input_currency"] == option["input_currency"]
    assert entry["input_amount"] == option["input_amount"] * times
    assert entry["output_currency"] == option["output_currency"]
    assert entry["output_amount"] == option["output_amount"] * times
    assert entry["times"] == times
    assert entry["timestamp"]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("refinement_type", "times"),
    [
        ("dust_to_shard", 1),
        ("dust_to_shard", 2),
        ("shard_to_dust", 1),
        ("shard_to_cuboid", 1),
        ("cuboid_to_shard", 3),
        ("cuboid_to_ele", 1),
    ],
)
async def test_insufficient_balance_does_not_mutate_ledger(
    schema_ready,
    refinement_type,
    times,
):
    start = {"dust": 99, "shard": 9, "cuboid": 9, "ele": 4}
    user = await _create_user(**start)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.post(
            "/api/forge/refine",
            headers=headers,
            json={"refinement_type": refinement_type, "times": times},
        )

    assert response.status_code == 400, response.text
    assert "Insufficient" in response.json()["detail"]

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert _balances(ledger) == start
    assert ledger.transaction_log == []


@pytest.mark.asyncio
async def test_missing_ledger_insufficient_refine_does_not_create_row(schema_ready):
    user = await _create_user(with_ledger=False)
    headers = await _auth_headers(user.id)

    async with await _client() as client:
        response = await client.post(
            "/api/forge/refine",
            headers=headers,
            json={"refinement_type": "dust_to_shard", "times": 1},
        )

    assert response.status_code == 400, response.text
    assert await _ledger(user.id) is None


@pytest.mark.asyncio
async def test_refine_rejects_missing_or_invalid_authorization(schema_ready):
    user = await _create_user(dust=500, shard=50, cuboid=20, ele=1)
    payload = {"refinement_type": "dust_to_shard", "times": 1}

    async with await _client() as client:
        missing = await client.post("/api/forge/refine", json=payload)
        bare = await client.post(
            "/api/forge/refine",
            headers={"Authorization": "Bearer"},
            json=payload,
        )
        invalid = await client.post(
            "/api/forge/refine",
            headers={"Authorization": "Bearer not-a-real-session"},
            json=payload,
        )

    assert missing.status_code == 401, missing.text
    assert missing.json()["detail"] == "Missing or invalid authorization header"
    assert bare.status_code == 401, bare.text
    assert bare.json()["detail"] == "Missing or invalid authorization header"
    assert invalid.status_code == 401, invalid.text
    assert invalid.json()["detail"] == "Invalid or expired session"

    ledger = await _ledger(user.id)
    assert ledger is not None
    assert _balances(ledger) == {"dust": 500, "shard": 50, "cuboid": 20, "ele": 1}
    assert ledger.transaction_log == []
