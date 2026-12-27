"""Incubator API router — catalog, ownership, and purchases."""
from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.services import incubator_service, session_service
from app.services.incubator_service import IncubatorError

router = APIRouter(prefix="/incubators", tags=["incubators"])


class IncubatorPurchaseRequest(BaseModel):
    incubator_type: str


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


@router.get("/catalog")
async def get_incubator_catalog():
    """Return incubator tier definitions and base hatch times."""
    return incubator_service.get_catalog()


@router.get("")
@router.get("/")
async def list_incubators(
    authorization: str = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
):
    """Return the current user's incubators, granting the starter Hearth if missing."""
    user_id = await get_current_user_id(authorization)
    incubators = await incubator_service.list_user_incubators(db, user_id)
    owned_counts: dict[str, int] = {}
    for incubator in incubators:
        owned_counts[incubator.incubator_type] = owned_counts.get(incubator.incubator_type, 0) + 1
    return {
        "incubators": [incubator_service.serialize_incubator(item) for item in incubators],
        "owned_counts": owned_counts,
    }


@router.post("/purchase")
async def purchase_incubator(
    request: IncubatorPurchaseRequest,
    authorization: str = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
):
    """Purchase a disposable or permanent incubator tier."""
    user_id = await get_current_user_id(authorization)
    try:
        incubator = await incubator_service.purchase_incubator(
            db, user_id, request.incubator_type
        )
    except IncubatorError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc))
    return incubator_service.serialize_incubator(incubator)
