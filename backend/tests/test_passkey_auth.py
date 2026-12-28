"""TekTribe Passkey exchange, JWKS verification, and session tests."""
from __future__ import annotations

import base64
import time
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.main import app
from app.models import CurrencyLedger, LockdownState, User, UserIncubator
from app.services import overseer_id_service
from app.services.overseer_id_service import reset_jwks_cache

ISSUER = "https://id.overseer.ae"
CLIENT_ID = "tektribe-trainer"
REDIRECT_URI = "http://localhost:5173/callback"
KID = "tektribe-test-key"
ES256_KID = "overseer-id-es256-1"


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


class SigningKey:
    def __init__(self, kid: str = KID):
        self.private_key = Ed25519PrivateKey.generate()
        self.kid = kid
        public_bytes = self.private_key.public_key().public_bytes_raw()
        self.jwk = {
            "kty": "OKP",
            "crv": "Ed25519",
            "alg": "EdDSA",
            "use": "sig",
            "kid": kid,
            "x": _b64url(public_bytes),
        }

    def mint(self, claims: dict, *, kid: str | None = None) -> str:
        headers = {"kid": kid or self.kid, "alg": "EdDSA"}
        return jwt.encode(claims, self.private_key, algorithm="EdDSA", headers=headers)


class ES256SigningKey:
    def __init__(self, kid: str = ES256_KID):
        self.private_key = ec.generate_private_key(ec.SECP256R1())
        self.kid = kid
        numbers = self.private_key.public_key().public_numbers()
        self.jwk = {
            "kty": "EC",
            "crv": "P-256",
            "use": "sig",
            "alg": "ES256",
            "kid": kid,
            "x": _b64url(numbers.x.to_bytes(32, "big")),
            "y": _b64url(numbers.y.to_bytes(32, "big")),
        }

    def mint(self, claims: dict, *, kid: str | None = None, alg: str = "ES256") -> str:
        headers = {"kid": kid or self.kid, "alg": alg}
        return jwt.encode(claims, self.private_key, algorithm="ES256", headers=headers)


def _claims(**overrides) -> dict:
    now = datetime.now(timezone.utc)
    payload = {
        "iss": ISSUER,
        "sub": f"tt_{uuid4()}",
        "aud": CLIENT_ID,
        "credential_id": "cred_abc123",
        "pubkey_p256": "0x04" + ("11" * 32) + ("22" * 32),
        "p256_x": "0x" + ("11" * 32),
        "p256_y": "0x" + ("22" * 32),
        "display_name": "Ember Trainer",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=1)).timestamp()),
    }
    payload.update(overrides)
    return payload


class FakeResponse:
    def __init__(self, status_code: int, payload):
        self.status_code = status_code
        self._payload = payload

    def json(self):
        return self._payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")


@pytest.fixture
def signing_key():
    return SigningKey()


@pytest.fixture
def mock_overseer(monkeypatch, signing_key):
    state = {
        "token_status": 200,
        "id_token": None,
        "jwks_keys": [signing_key.jwk],
        "token_calls": 0,
        "jwks_calls": 0,
    }

    async def fake_request(method: str, url: str, **kwargs):
        if url.endswith("/.well-known/jwks.json"):
            state["jwks_calls"] += 1
            return FakeResponse(200, {"keys": state["jwks_keys"]})
        if url.endswith("/token"):
            state["token_calls"] += 1
            if state["token_status"] >= 400:
                return FakeResponse(state["token_status"], {"error": "invalid_grant"})
            token = state["id_token"]
            return FakeResponse(
                200,
                {"id_token": token, "token_type": "Bearer", "expires_in": 3600},
            )
        raise AssertionError(f"Unexpected URL {url}")

    monkeypatch.setattr(overseer_id_service, "_http_request", fake_request)
    reset_jwks_cache()
    return state


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as async_client:
        yield async_client


async def _exchange(client: AsyncClient, **overrides):
    payload = {
        "code": "auth-code",
        "code_verifier": "pkce-verifier",
        "redirect_uri": REDIRECT_URI,
    }
    payload.update(overrides)
    return await client.post("/api/auth/exchange", json=payload)


async def _load_user(tektribe_id: str) -> User | None:
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(User).where(User.tektribe_id == tektribe_id))
        return result.scalar_one_or_none()


@pytest.mark.asyncio
async def test_new_passkey_user_creates_account_graph(client, mock_overseer, signing_key):
    claims = _claims()
    mock_overseer["id_token"] = signing_key.mint(claims)

    response = await _exchange(client)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["is_new_user"] is True
    assert body["tektribe_id"] == claims["sub"]
    assert body["passkey_pubkey"] == claims["pubkey_p256"]
    assert body["display_name"] == claims["display_name"]
    assert body["email"] is None
    assert body["session_token"]

    user = await _load_user(claims["sub"])
    assert user is not None
    assert user.email is None
    assert user.passport_id is None
    assert user.passkey_credential_id == claims["credential_id"]
    assert user.passkey_pubkey == claims["pubkey_p256"]

    async with AsyncSessionLocal() as session:
        lockdown = await session.execute(
            select(LockdownState).where(LockdownState.user_id == user.id)
        )
        ledger = await session.execute(
            select(CurrencyLedger).where(CurrencyLedger.user_id == user.id)
        )
        incubators = await session.execute(
            select(UserIncubator).where(UserIncubator.user_id == user.id)
        )
        assert lockdown.scalar_one_or_none() is not None
        assert ledger.scalar_one_or_none() is not None
        starter = incubators.scalars().all()
        assert any(row.incubator_type == "hearth_permanent" for row in starter)


@pytest.mark.asyncio
async def test_returning_passkey_user_updates_credential_and_display_name(
    client, mock_overseer, signing_key
):
    claims = _claims()
    mock_overseer["id_token"] = signing_key.mint(claims)
    first = await _exchange(client)
    assert first.status_code == 200, first.text
    user_id = first.json()["user_id"]

    updated = _claims(
        sub=claims["sub"],
        credential_id="cred_rotated",
        display_name="Renamed Trainer",
        pubkey_p256=claims["pubkey_p256"],
    )
    mock_overseer["id_token"] = signing_key.mint(updated)
    second = await _exchange(client)
    assert second.status_code == 200, second.text
    body = second.json()
    assert body["is_new_user"] is False
    assert body["user_id"] == user_id
    assert body["display_name"] == "Renamed Trainer"

    user = await _load_user(claims["sub"])
    assert user is not None
    assert user.id == user_id
    assert user.passkey_credential_id == "cred_rotated"
    assert user.display_name == "Renamed Trainer"


@pytest.mark.asyncio
async def test_rejects_invalid_signature(client, mock_overseer, signing_key):
    other = SigningKey()
    mock_overseer["id_token"] = other.mint(_claims())
    mock_overseer["jwks_keys"] = [signing_key.jwk]
    response = await _exchange(client)
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_rejects_expired_token(client, mock_overseer, signing_key):
    now = int(time.time())
    mock_overseer["id_token"] = signing_key.mint(_claims(iat=now - 120, exp=now - 60))
    response = await _exchange(client)
    assert response.status_code == 401
    assert "expired" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_rejects_wrong_issuer(client, mock_overseer, signing_key):
    mock_overseer["id_token"] = signing_key.mint(_claims(iss="https://evil.example"))
    response = await _exchange(client)
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_rejects_wrong_audience(client, mock_overseer, signing_key):
    mock_overseer["id_token"] = signing_key.mint(_claims(aud="someone-else"))
    response = await _exchange(client)
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_rejects_missing_sub(client, mock_overseer, signing_key):
    claims = _claims()
    claims.pop("sub")
    mock_overseer["id_token"] = signing_key.mint(claims)
    response = await _exchange(client)
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_rejects_token_endpoint_failure(client, mock_overseer, signing_key):
    mock_overseer["token_status"] = 400
    mock_overseer["id_token"] = signing_key.mint(_claims())
    response = await _exchange(client)
    assert response.status_code == 401
    assert "exchange failed" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_auth_me_succeeds_for_passkey_user_without_email(
    client, mock_overseer, signing_key
):
    claims = _claims()
    mock_overseer["id_token"] = signing_key.mint(claims)
    login = await _exchange(client)
    assert login.status_code == 200, login.text
    token = login.json()["session_token"]

    me = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200, me.text
    body = me.json()
    assert body["email"] is None
    assert body["tektribe_id"] == claims["sub"]
    assert body["display_name"] == claims["display_name"]
    assert body["passkey_pubkey"] == claims["pubkey_p256"]


@pytest.mark.asyncio
async def test_logout_revokes_redis_session(client, mock_overseer, signing_key):
    mock_overseer["id_token"] = signing_key.mint(_claims())
    login = await _exchange(client)
    token = login.json()["session_token"]

    logout = await client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})
    assert logout.status_code == 200
    assert logout.json() == {"status": "logged_out"}

    me = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 401


@pytest.mark.asyncio
async def test_unknown_kid_refreshes_jwks_once(client, mock_overseer, signing_key):
    rotated = SigningKey(kid="rotated-key")
    mock_overseer["jwks_keys"] = [signing_key.jwk]
    mock_overseer["id_token"] = rotated.mint(_claims(), kid="rotated-key")

    original = overseer_id_service._http_request

    async def refresh_on_second_jwks(method: str, url: str, **kwargs):
        if url.endswith("/.well-known/jwks.json") and mock_overseer["jwks_calls"] >= 1:
            mock_overseer["jwks_keys"] = [rotated.jwk]
        return await original(method, url, **kwargs)

    overseer_id_service._http_request = refresh_on_second_jwks
    try:
        response = await _exchange(client)
    finally:
        overseer_id_service._http_request = original

    assert response.status_code == 200, response.text
    assert mock_overseer["jwks_calls"] >= 2


@pytest.mark.asyncio
async def test_legacy_login_is_gone(client):
    response = await client.post("/api/auth/login", json={})
    assert response.status_code == 410
    assert "TekTribe Passkey" in response.json()["detail"]


@pytest.fixture
def es256_signing_key():
    return ES256SigningKey()


@pytest.mark.asyncio
async def test_es256_exchange_creates_passkey_user(
    client, mock_overseer, es256_signing_key
):
    claims = _claims()
    mock_overseer["jwks_keys"] = [es256_signing_key.jwk]
    mock_overseer["id_token"] = es256_signing_key.mint(claims)

    response = await _exchange(client)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["is_new_user"] is True
    assert body["tektribe_id"] == claims["sub"]
    assert body["session_token"]

    user = await _load_user(claims["sub"])
    assert user is not None
    assert user.email is None
    assert user.passport_id is None
    assert user.tektribe_id == claims["sub"]


@pytest.mark.asyncio
async def test_es256_rejects_invalid_signature(
    client, mock_overseer, es256_signing_key
):
    other = ES256SigningKey()
    mock_overseer["jwks_keys"] = [es256_signing_key.jwk]
    mock_overseer["id_token"] = other.mint(_claims())
    response = await _exchange(client)
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_es256_rejects_expired_token(client, mock_overseer, es256_signing_key):
    now = int(time.time())
    mock_overseer["jwks_keys"] = [es256_signing_key.jwk]
    mock_overseer["id_token"] = es256_signing_key.mint(_claims(iat=now - 120, exp=now - 60))
    response = await _exchange(client)
    assert response.status_code == 401
    assert "expired" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_es256_rejects_alg_key_mismatch(
    client, mock_overseer, signing_key, es256_signing_key
):
    claims = _claims()
    mock_overseer["jwks_keys"] = [signing_key.jwk]
    mock_overseer["id_token"] = es256_signing_key.mint(claims, kid=signing_key.kid)
    mismatch = await _exchange(client)
    assert mismatch.status_code == 401

    mock_overseer["jwks_keys"] = [es256_signing_key.jwk]
    mock_overseer["id_token"] = signing_key.mint(claims, kid=es256_signing_key.kid)
    reverse = await _exchange(client)
    assert reverse.status_code == 401
