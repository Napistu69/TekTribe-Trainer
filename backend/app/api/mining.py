"""Mining Pit API — status and Seismic Strike submissions."""
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.services import session_service
from app.services.mining_service import MiningError, get_status, submit_mining

router = APIRouter(prefix="/mining", tags=["mining"])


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


@router.get("/status")
async def mining_status(
    authorization: str = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
):
    """Live Mining Pit unlock progress, miners, cooldown, and material catalog."""
    user_id = await get_current_user_id(authorization)
    return await get_status(db, user_id)


@router.post("/submit")
async def mining_submit(
    request: dict,
    authorization: str = Header(None, alias="Authorization"),
    db: AsyncSession = Depends(get_db),
):
    """Commit a Seismic Strike score and grant Dust plus mined materials."""
    user_id = await get_current_user_id(authorization)
    companion_uuid = request.get("companion_uuid")
    if not companion_uuid or not isinstance(companion_uuid, str):
        raise HTTPException(status_code=400, detail="companion_uuid is required")

    try:
        return await submit_mining(
            db,
            user_id,
            companion_uuid,
            request.get("score"),
            request.get("duration_seconds"),
        )
    except MiningError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    except Exception as exc:
        # submit_mining rolls the session back before leaving, so Dust and
        # materials are not half-written. Surface a normal 500 to the client.
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Mining rewards could not be saved",
        ) from exc
