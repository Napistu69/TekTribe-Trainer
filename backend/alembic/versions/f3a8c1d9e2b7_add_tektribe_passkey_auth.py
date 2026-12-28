"""add TekTribe Passkey identity columns and nullable legacy Passport fields

Revision ID: f3a8c1d9e2b7
Revises: e7f2a9c4d1b8
Create Date: 2026-12-28
"""
from alembic import op
import sqlalchemy as sa


revision = "f3a8c1d9e2b7"
down_revision = "e7f2a9c4d1b8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("tektribe_id", sa.String(length=128), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("passkey_credential_id", sa.Text(), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("passkey_pubkey", sa.String(length=132), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("display_name", sa.String(length=120), nullable=True),
    )
    op.create_index(
        op.f("ix_users_tektribe_id"),
        "users",
        ["tektribe_id"],
        unique=True,
    )
    op.alter_column(
        "users",
        "passport_id",
        existing_type=sa.Text(),
        nullable=True,
    )
    op.alter_column(
        "users",
        "email",
        existing_type=sa.String(length=255),
        nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        "users",
        "email",
        existing_type=sa.String(length=255),
        nullable=False,
    )
    op.alter_column(
        "users",
        "passport_id",
        existing_type=sa.Text(),
        nullable=False,
    )
    op.drop_index(op.f("ix_users_tektribe_id"), table_name="users")
    op.drop_column("users", "display_name")
    op.drop_column("users", "passkey_pubkey")
    op.drop_column("users", "passkey_credential_id")
    op.drop_column("users", "tektribe_id")
