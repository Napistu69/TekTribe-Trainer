"""Application configuration using Pydantic Settings."""
import os
from pydantic_settings import BaseSettings


# Browser origins allowed to call the API with credentials.
# CORS_ORIGINS (comma-separated) is merged on top of this list.
DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173",
    "https://napisnest.com",
    "https://www.napisnest.com",
    "https://tektribe-trainer.vercel.app",
    "https://tektribe-trainer.pages.dev",
)


class Settings(BaseSettings):
    """Environment-based configuration."""
    
    # Database
    database_url: str = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/tektribe")
    
    # Redis
    redis_url: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    
    # Security
    secret_key: str = "change-me-in-production"
    session_ttl_hours: int = 24

    # TekTribe Passkey identity provider (id.overseer.ae)
    overseer_id_issuer: str = os.getenv("OVERSEER_ID_ISSUER", "https://id.overseer.ae")
    overseer_id_client_id: str = os.getenv("OVERSEER_ID_CLIENT_ID", "tektribe-trainer")

    # Extra browser origins, comma-separated. Merged into DEFAULT_CORS_ORIGINS.
    cors_origins: str = ""
    
    # Game settings
    lockdown_min_imprint: int = 0
    lockdown_min_care_actions: int = 0
    lockdown_min_days: int = 0
    imprint_max: int = 100
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()


def merge_cors_origins(extra: str | None = None) -> list[str]:
    """Built-in CORS allowlist plus comma-separated extras.

    Blank entries are dropped. An extra that repeats a default is kept once.
    `extra` defaults to the CORS_ORIGINS setting.
    """
    if extra is None:
        extra = settings.cors_origins
    origins: list[str] = []
    seen: set[str] = set()
    for origin in (*DEFAULT_CORS_ORIGINS, *extra.split(",")):
        cleaned = origin.strip()
        if not cleaned or cleaned in seen:
            continue
        seen.add(cleaned)
        origins.append(cleaned)
    return origins
