"""Authentication API router."""
import logging

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import create_session_token
from app.schemas import AuthResponse, ExchangeRequest, UserResponse
from app.services import session_service, user_service
from app.services.overseer_id_service import OverseerIdError, exchange_authorization_code

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["authentication"])

PASSPORT_GONE_DETAIL = (
    "Immutable Passport login is no longer available. Sign in with TekTribe Passkey."
)


def _auth_response(user, token: str, is_new_user: bool) -> AuthResponse:
    return AuthResponse(
        user_id=user.id,
        session_token=token,
        is_new_user=is_new_user,
        lockdown_state={
            "is_active": True,
            "graduated_at": None,
            "care_actions_completed": 0,
            "min_imprint_achieved": 0,
        },
        email=user.email,
        tektribe_id=user.tektribe_id,
        passkey_pubkey=user.passkey_pubkey,
        display_name=user.display_name,
    )


@router.post("/login")
async def login():
    """Legacy Immutable Passport login is retired."""
    raise HTTPException(
        status_code=status.HTTP_410_GONE,
        detail=PASSPORT_GONE_DETAIL,
    )


@router.post("/exchange", response_model=AuthResponse)
async def exchange(
    request: ExchangeRequest,
    db: AsyncSession = Depends(get_db),
):
    """Exchange a TekTribe Passkey authorization code for a Trainer session."""
    try:
        claims = await exchange_authorization_code(
            code=request.code,
            code_verifier=request.code_verifier,
            redirect_uri=request.redirect_uri,
        )
        user, is_new_user = await user_service.get_or_create_passkey_user(
            db=db,
            tektribe_id=claims["sub"],
            passkey_credential_id=claims.get("credential_id"),
            passkey_pubkey=claims.get("pubkey_p256"),
            display_name=claims.get("display_name"),
        )

        token = create_session_token(user.id)
        await session_service.create_session(user.id, token)
        return _auth_response(user, token, is_new_user)
    except OverseerIdError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unexpected error during passkey exchange")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Authentication failed",
        )


@router.get("/me", response_model=UserResponse)
async def get_current_user(
    authorization: str = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
):
    """Get the current authenticated user's profile."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authorization header",
        )
    
    token = authorization.replace("Bearer ", "")
    user_id = await session_service.validate_session(token)
    
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session",
        )
    
    user = await user_service.get_user_by_id(user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    
    return UserResponse.model_validate(user)


@router.post("/logout")
async def logout(authorization: str = Header(None, alias="Authorization")):
    """Revoke the current session."""
    if authorization and authorization.startswith("Bearer "):
        token = authorization.replace("Bearer ", "")
        await session_service.revoke_session(token)
    return {"status": "logged_out"}
