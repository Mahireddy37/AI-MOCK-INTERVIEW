from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from resume_api.core.config import get_settings

settings = get_settings()

engine = create_async_engine(settings.database_url, echo=False, future=True)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with SessionLocal() as session:
        yield session


async def init_db() -> None:
    get_settings().ensure_dirs()
    # Import models so they register on Base.metadata before create_all
    from resume_api import models  # noqa: F401

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.run_sync(_add_missing_columns)


def _add_missing_columns(sync_conn) -> None:
    """create_all never alters existing tables: add columns introduced after a database was created."""
    from sqlalchemy import inspect, text

    cols = {c["name"] for c in inspect(sync_conn).get_columns("tailoring_sessions")}
    if "user_id" not in cols:
        sync_conn.execute(text("ALTER TABLE tailoring_sessions ADD COLUMN user_id INTEGER"))
        sync_conn.execute(text("CREATE INDEX IF NOT EXISTS ix_tailoring_sessions_user_id ON tailoring_sessions (user_id)"))
