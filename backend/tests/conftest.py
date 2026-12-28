"""Test harness shared by the backend suite.

pytest-asyncio runs each test on its own event loop, while the SQLAlchemy
engine in app.core.database and the Redis pool in session_service are
process-global. Connections checked out on one loop cannot be reused on
the next. Dispose both pools after every test so the following test opens
connections on its own loop.
"""
import pytest

from app.core.database import engine
from app.services.session_service import redis_pool


@pytest.fixture(autouse=True)
async def _dispose_db_pool_between_tests():
    yield
    await engine.dispose()
    await redis_pool.disconnect()
