"""Forge API router — REST endpoints for currency refinement and crafting."""
from fastapi import APIRouter, Header, HTTPException, status

from app.schemas import (
    ForgeCraftRequest,
    ForgeOptionResponse,
    ForgeRefineRequest,
    ForgeRefineResponse,
)
from app.services import session_service, forge_service
from app.services.forge_service import ForgeError

router = APIRouter(prefix="/forge", tags=["forge"])


async def get_current_user_id(authorization: str = Header(None, alias="Authorization")) -> str:
    """Extract and validate user_id from session token."""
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
    return user_id


@router.get("/options", response_model=list[ForgeOptionResponse])
async def get_forge_options():
    """Get available refinement options with rates."""
    options = await forge_service.get_refinement_options()
    return [ForgeOptionResponse(**opt) for opt in options]


@router.post("/refine", response_model=ForgeRefineResponse)
async def refine_currency(
    request: ForgeRefineRequest,
    authorization: str = Header(None, alias="Authorization"),
):
    """Refine or unrefine currency (Dust <> Shards <> Tek). $ELE is disconnected."""
    user_id = await get_current_user_id(authorization)
    
    result = await forge_service.refine_currency(
        user_id=user_id,
        refinement_type=request.refinement_type,
        times=request.times,
    )
    
    if not result.get("success"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result.get("error", "Refinement failed"),
        )
    
    return ForgeRefineResponse(**result)


@router.get("/blueprints")
async def get_forge_blueprints(
    authorization: str = Header(None, alias="Authorization"),
):
    """List Phase 2 tool and gear blueprints with live ingredient counts."""
    user_id = await get_current_user_id(authorization)
    return await forge_service.get_blueprints(user_id)


@router.post("/craft")
async def craft_forge_blueprint(
    request: ForgeCraftRequest,
    authorization: str = Header(None, alias="Authorization"),
):
    """Craft a unique tool or companion gear piece from a locked blueprint."""
    user_id = await get_current_user_id(authorization)
    try:
        return await forge_service.craft_blueprint(user_id, request.blueprint_id)
    except ForgeError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
