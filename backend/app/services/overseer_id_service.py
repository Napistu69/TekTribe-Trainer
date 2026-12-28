"""TekTribe Passkey identity: token exchange and local JWKS verification."""
from __future__ import annotations

import base64
import json
import logging
import time
from typing import Any, Optional, Union

import httpx
import jwt
from cryptography.hazmat.primitives.asymmetric.ec import EllipticCurvePublicKey
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from jwt.algorithms import ECAlgorithm

from app.core.config import settings

logger = logging.getLogger(__name__)

JWKS_TTL_SECONDS = 600
ALLOWED_REDIRECT_URIS = frozenset(
    {
        "https://www.napisnest.com/callback",
        "https://napisnest.com/callback",
        "http://localhost:5173/callback",
        "http://localhost:4173/callback",
    }
)

_jwks_cache: dict[str, Any] = {"keys": None, "fetched_at": 0.0}

SUPPORTED_ALGS = frozenset({"ES256", "EdDSA"})
PublicKey = Union[EllipticCurvePublicKey, Ed25519PublicKey]


class OverseerIdError(Exception):
    """Raised when TekTribe ID exchange or token verification fails."""

    def __init__(self, message: str, status_code: int = 401):
        super().__init__(message)
        self.status_code = status_code


def _issuer() -> str:
    return settings.overseer_id_issuer.rstrip("/")


def _b64url_decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


def reset_jwks_cache() -> None:
    """Clear the in-memory JWKS cache (used by tests)."""
    _jwks_cache["keys"] = None
    _jwks_cache["fetched_at"] = 0.0


async def _http_request(method: str, url: str, **kwargs) -> httpx.Response:
    async with httpx.AsyncClient(timeout=15.0) as client:
        return await client.request(method, url, **kwargs)


async def fetch_jwks(*, force: bool = False) -> list[dict[str, Any]]:
    """Fetch and cache the issuer JWKS document."""
    now = time.monotonic()
    cached = _jwks_cache["keys"]
    if (
        not force
        and cached is not None
        and (now - float(_jwks_cache["fetched_at"])) < JWKS_TTL_SECONDS
    ):
        return cached

    url = f"{_issuer()}/.well-known/jwks.json"
    try:
        response = await _http_request("GET", url)
        response.raise_for_status()
        payload = response.json()
    except Exception as exc:
        logger.exception("Failed to fetch TekTribe ID JWKS")
        raise OverseerIdError("Unable to fetch TekTribe ID signing keys", 502) from exc

    keys = payload.get("keys") if isinstance(payload, dict) else None
    if not isinstance(keys, list) or not keys:
        raise OverseerIdError("TekTribe ID JWKS document is empty", 502)

    _jwks_cache["keys"] = keys
    _jwks_cache["fetched_at"] = now
    return keys


def _jwk_matches_alg(jwk: dict[str, Any], alg: str) -> bool:
    """Return True when the JWK type matches the JWT header algorithm."""
    jwk_alg = jwk.get("alg")
    if jwk_alg and jwk_alg != alg:
        return False
    if alg == "ES256":
        return jwk.get("kty") == "EC" and jwk.get("crv") == "P-256"
    if alg == "EdDSA":
        return jwk.get("kty") == "OKP" and jwk.get("crv") == "Ed25519"
    return False


def _es256_key_from_jwk(jwk: dict[str, Any]) -> EllipticCurvePublicKey:
    if not _jwk_matches_alg(jwk, "ES256"):
        raise OverseerIdError("Unsupported TekTribe ID signing key")
    if not jwk.get("x") or not jwk.get("y"):
        raise OverseerIdError("TekTribe ID signing key is missing public material")
    try:
        key = ECAlgorithm.from_jwk(json.dumps(jwk))
    except Exception as exc:
        raise OverseerIdError("Unsupported TekTribe ID signing key") from exc
    if not isinstance(key, EllipticCurvePublicKey):
        raise OverseerIdError("Unsupported TekTribe ID signing key")
    return key


def _ed25519_key_from_jwk(jwk: dict[str, Any]) -> Ed25519PublicKey:
    if not _jwk_matches_alg(jwk, "EdDSA"):
        raise OverseerIdError("Unsupported TekTribe ID signing key")
    x = jwk.get("x")
    if not x or not isinstance(x, str):
        raise OverseerIdError("TekTribe ID signing key is missing public material")
    return Ed25519PublicKey.from_public_bytes(_b64url_decode(x))


def _public_key_from_jwk(jwk: dict[str, Any], alg: str) -> PublicKey:
    if not _jwk_matches_alg(jwk, alg):
        raise OverseerIdError("TekTribe ID signing key does not match token algorithm")
    if alg == "ES256":
        return _es256_key_from_jwk(jwk)
    if alg == "EdDSA":
        return _ed25519_key_from_jwk(jwk)
    raise OverseerIdError("Invalid TekTribe Passkey token")


def _select_jwk(
    keys: list[dict[str, Any]],
    kid: Optional[str],
    alg: str,
) -> Optional[dict[str, Any]]:
    if kid:
        for key in keys:
            if key.get("kid") == kid:
                return key
        return None
    for key in keys:
        if _jwk_matches_alg(key, alg):
            return key
    return None


async def _resolve_signing_key(token: str) -> tuple[PublicKey, str]:
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise OverseerIdError("Invalid TekTribe Passkey token") from exc

    alg = header.get("alg")
    if alg not in SUPPORTED_ALGS:
        raise OverseerIdError("Invalid TekTribe Passkey token")

    kid = header.get("kid")
    keys = await fetch_jwks()
    jwk = _select_jwk(keys, kid, alg)
    if jwk is None and kid:
        keys = await fetch_jwks(force=True)
        jwk = _select_jwk(keys, kid, alg)
    if jwk is None:
        raise OverseerIdError("Unknown TekTribe ID signing key")
    return _public_key_from_jwk(jwk, alg), alg


async def verify_id_token(id_token: str) -> dict[str, Any]:
    """Verify an id_token JWT locally against the issuer JWKS."""
    if not id_token or not isinstance(id_token, str):
        raise OverseerIdError("Invalid TekTribe Passkey token")

    public_key, alg = await _resolve_signing_key(id_token)
    try:
        claims = jwt.decode(
            id_token,
            public_key,
            algorithms=[alg],
            audience=settings.overseer_id_client_id,
            issuer=settings.overseer_id_issuer.rstrip("/"),
            options={"require": ["exp", "iat", "sub", "iss", "aud"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise OverseerIdError("TekTribe Passkey token has expired") from exc
    except jwt.InvalidIssuerError as exc:
        raise OverseerIdError("Invalid TekTribe Passkey token issuer") from exc
    except jwt.InvalidAudienceError as exc:
        raise OverseerIdError("Invalid TekTribe Passkey token audience") from exc
    except jwt.PyJWTError as exc:
        raise OverseerIdError("Invalid TekTribe Passkey token") from exc

    sub = claims.get("sub")
    if not isinstance(sub, str) or not sub.strip():
        raise OverseerIdError("TekTribe Passkey token is missing subject")
    return claims


async def exchange_authorization_code(
    *,
    code: str,
    code_verifier: str,
    redirect_uri: str,
) -> dict[str, Any]:
    """Exchange an authorization code for a verified id_token payload."""
    if redirect_uri not in ALLOWED_REDIRECT_URIS:
        raise OverseerIdError("Redirect URI is not allowed", 400)
    if not code or not code_verifier:
        raise OverseerIdError("Authorization code and PKCE verifier are required", 400)

    url = f"{_issuer()}/token"
    body = {
        "grant_type": "authorization_code",
        "code": code,
        "code_verifier": code_verifier,
        "redirect_uri": redirect_uri,
        "client_id": settings.overseer_id_client_id,
    }
    try:
        response = await _http_request("POST", url, json=body)
    except Exception as exc:
        logger.exception("TekTribe ID token endpoint request failed")
        raise OverseerIdError("TekTribe ID token exchange failed", 502) from exc

    if response.status_code >= 400:
        logger.warning("TekTribe ID token endpoint returned %s", response.status_code)
        raise OverseerIdError("TekTribe ID token exchange failed", 401)

    try:
        payload = response.json()
    except Exception as exc:
        raise OverseerIdError("TekTribe ID token exchange failed", 502) from exc

    id_token = payload.get("id_token") if isinstance(payload, dict) else None
    if not id_token:
        raise OverseerIdError("TekTribe ID token exchange failed", 401)

    return await verify_id_token(id_token)
