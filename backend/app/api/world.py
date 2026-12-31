"""Stonecrest Edge world API — state and harvest."""
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.services import session_service
from app.services.world_service import (
    WorldError,
    equip_field_companion,
    equip_tool,
    get_world_state,
    harvest_node,
    pulse_sonar,
)

router = APIRouter(prefix="/world", tags=["world"])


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


def _world_error_response(exc: WorldError):
    if exc.status_code in {409, 429} and exc.extra:
        body = {"detail": exc.detail, **exc.extra}
        return JSONResponse(status_code=exc.status_code, content=body)
    raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@router.get("/state")
async def world_state(
    companion_uuid: str | None = Query(None),
    authorization: str = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
):
    """Live Stonecrest Edge unlock, nodes, companion, tools, and daily harvests."""
    user_id = await get_current_user_id(authorization)
    return await get_world_state(db, user_id, companion_uuid)


@router.post("/harvest")
async def world_harvest(
    request: dict,
    authorization: str = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
):
    """Commit a node harvest and grant Dust plus mined materials."""
    user_id = await get_current_user_id(authorization)
    try:
        return await harvest_node(db, user_id, request)
    except WorldError as exc:
        return _world_error_response(exc)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="World harvest could not be saved",
        ) from exc


@router.post("/equip")
async def world_equip(
    request: dict,
    authorization: str = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
):
    """Equip an unlocked pickaxe tier and/or switch the active field companion."""
    user_id = await get_current_user_id(authorization)
    companion = request.get("companion", request.get("active_field_companion"))
    tool_tier = request.get("tool_tier")
    if companion is None and not isinstance(tool_tier, str):
        raise HTTPException(status_code=400, detail="tool_tier must be a string")
    try:
        payload: dict = {"success": True}
        if companion is not None:
            if not isinstance(companion, str):
                raise WorldError(400, "companion must be one of the 14 TekTribe field species")
            payload.update(await equip_field_companion(user_id, companion))
        if tool_tier is not None:
            if not isinstance(tool_tier, str):
                raise HTTPException(status_code=400, detail="tool_tier must be a string")
            payload.update(await equip_tool(db, user_id, tool_tier))
        return payload
    except WorldError as exc:
        return _world_error_response(exc)


@router.post("/sonar")
async def world_sonar(
    request: dict,
    authorization: str = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
):
    """Pulse Parasaur Sonar to reveal buried Mycelial Geode veins."""
    user_id = await get_current_user_id(authorization)
    try:
        return await pulse_sonar(db, user_id, request)
    except WorldError as exc:
        return _world_error_response(exc)
