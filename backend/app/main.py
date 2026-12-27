"""FastAPI application entry point."""
import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)

from app.api.auth import router as auth_router
from app.api.eggs import router as eggs_router
from app.api.companions import router as companions_router
from app.api.care import router as care_router
from app.api.training import router as training_router
from app.api.expeditions import router as expeditions_router
from app.api.expedition_actions import router as expedition_actions_router
from app.api.economy import router as economy_router
from app.api.admin import router as admin_router
from app.api.dialogue import router as dialogue_router
from app.api.lockdown import router as lockdown_router
from app.api.egg_shop import router as egg_shop_router
from app.api.inventory import router as inventory_router
from app.api.forge import router as forge_router
from app.api.biome_unlock import router as biome_unlock_router
from app.api.mining import router as mining_router
from app.api.world import router as world_router
from app.api.incubators import router as incubators_router
from app.core.config import merge_cors_origins

app = FastAPI(
    title="TekTribe Trainer API",
    description="Backend API for the TekTribe Trainer PWA",
    version="0.1.0",
)

# Same list the global 500 handler consults, so error responses cannot
# widen the allowlist past what CORSMiddleware already permits.
CORS_ALLOW_ORIGINS = merge_cors_origins()

# CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ALLOW_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _error_cors_headers(request: Request) -> dict[str, str]:
    """Credentialed CORS headers only for an Origin on the allowlist.

    Unlisted origins get neither Access-Control-Allow-Origin nor
    Access-Control-Allow-Credentials. Reflecting a foreign Origin with
    credentials would let any site read the error body.
    """
    origin = request.headers.get("origin")
    if not origin or origin not in CORS_ALLOW_ORIGINS:
        return {}
    return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
    }


# Global exception handler to ensure CORS headers on error responses
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception", exc_info=exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
        headers=_error_cors_headers(request),
    )


@app.get("/")
async def root():
    return {"message": "TekTribe Trainer API", "docs": "/docs"}

# Routers
app.include_router(auth_router, prefix="/api")
app.include_router(eggs_router, prefix="/api")
app.include_router(companions_router, prefix="/api")
app.include_router(care_router, prefix="/api")
app.include_router(training_router, prefix="/api")
app.include_router(expeditions_router, prefix="/api")
app.include_router(expedition_actions_router, prefix="/api")
app.include_router(admin_router, prefix="/api")
app.include_router(economy_router, prefix="/api")
app.include_router(dialogue_router, prefix="/api")
app.include_router(lockdown_router, prefix="/api")
app.include_router(inventory_router, prefix="/api")
app.include_router(egg_shop_router, prefix="/api")
app.include_router(forge_router, prefix="/api")
app.include_router(biome_unlock_router, prefix="/api")
app.include_router(mining_router, prefix="/api")
app.include_router(world_router, prefix="/api")
app.include_router(incubators_router, prefix="/api")


@app.get("/health")
async def health_check():
    """Health check with Redis connectivity test.

    HTTP 200 and ``redis: ok`` when Redis answers. HTTP 503 and
    ``status: degraded`` when the ping fails, so a platform HTTP check
    (Fly.io) fails closed on a Redis outage.
    """
    from app.core.config import settings
    import redis.asyncio as redis

    client = None
    try:
        client = redis.from_url(settings.redis_url, decode_responses=True)
        await client.ping()
    except Exception as exc:
        return JSONResponse(
            status_code=503,
            content={
                "status": "degraded",
                "version": "0.1.0",
                "redis": f"error: {exc}",
            },
        )
    finally:
        if client is not None:
            try:
                await client.close()
            except Exception:
                pass

    return {"status": "ok", "version": "0.1.0", "redis": "ok"}
