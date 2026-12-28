"""User model — TekTribe Passkey accounts, with legacy Passport columns retained."""
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid4())
    )
    passport_id: Mapped[str | None] = mapped_column(Text, unique=True, nullable=True, index=True)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True, index=True)
    tektribe_id: Mapped[str | None] = mapped_column(
        String(128), unique=True, nullable=True, index=True
    )
    passkey_credential_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    passkey_pubkey: Mapped[str | None] = mapped_column(String(132), nullable=True)
    display_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    lockdown_graduated: Mapped[bool] = mapped_column(Boolean, default=False)
    lockdown_started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    care_action_count: Mapped[int] = mapped_column(Integer, default=0)
    egg_pull_count_today: Mapped[int] = mapped_column(Integer, default=0)
    last_egg_pull_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    equipped_tool_tier: Mapped[str | None] = mapped_column(String(32), nullable=True)
