"""Test harness shared by the backend suite.

pytest-asyncio runs each test on its own event loop, while the SQLAlchemy
engine in app.core.database is process-global. Connections checked out on
one loop cannot be pinged on the next. Dispose the pool after every test
so the following test opens connections on its own loop.
"""
import pytest

from app.core.database import engine


@pytest.fixture(autouse=True)
async def _dispose_db_pool_between_tests():
    yield
    await engine.dispose()
