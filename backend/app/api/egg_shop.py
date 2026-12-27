"""Egg shop API router — REST endpoints for purchasing eggs with shards."""
from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.services import session_service, egg_shop_service
from app.services.purchase_quantity import MAX_PURCHASE_QUANTITY

router = APIRouter(prefix="/shop", tags=["shop"])


class EggPurchaseRequest(BaseModel):
    rarity: str
    quantity: int = Field(default=1, ge=1, le=MAX_PURCHASE_QUANTITY)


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


async def get_optional_user_id(authorization: str | None = Header(None, alias="Authorization")) -> str | None:
    """Return the signed-in user when a valid session is present."""
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.replace("Bearer ", "")
    return await session_service.validate_session(token)


@router.get("/eggs")
async def get_egg_offerings(
    authorization: str | None = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
):
    """Get available egg shop offerings."""
    user_id = await get_optional_user_id(authorization)
    if user_id:
        offerings = await egg_shop_service.get_egg_shop_offerings_for_user(db, user_id)
    else:
        offerings = egg_shop_service.get_egg_shop_offerings()
    return {"offerings": offerings}


@router.post("/eggs/purchase")
async def purchase_egg(
    request: EggPurchaseRequest,
    authorization: str = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
):
    """Purchase an egg by rarity tier."""
    user_id = await get_current_user_id(authorization)
    if not request.rarity:
        raise HTTPException(status_code=400, detail="rarity required")

    result = await egg_shop_service.purchase_egg(db, user_id, request.rarity, request.quantity)
    if not result["success"]:
        raise HTTPException(
            status_code=result.get("status_code", status.HTTP_402_PAYMENT_REQUIRED),
            detail=result["error"],
        )
    return result
