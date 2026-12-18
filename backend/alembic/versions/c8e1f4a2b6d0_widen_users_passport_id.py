"""widen users.passport_id from VARCHAR(255) to TEXT

A database built only from the migration chain creates users.passport_id as
VARCHAR(255) (02af346352f7). The User model stores Immutable Passport proofs
in a Text column. Proofs longer than 255 characters fail the INSERT on a
fresh database and surface as a 500 on POST /api/auth/login.

Revision ID: c8e1f4a2b6d0
Revises: b7c1d2e3f4a5
Create Date: 2026-12-18
"""
from alembic import op
import sqlalchemy as sa


revision = "c8e1f4a2b6d0"
down_revision = "b7c1d2e3f4a5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "users",
        "passport_id",
        existing_type=sa.String(length=255),
        type_=sa.Text(),
        existing_nullable=False,
    )


def downgrade() -> None:
    op.alter_column(
        "users",
        "passport_id",
        existing_type=sa.Text(),
        type_=sa.String(length=255),
        existing_nullable=False,
    )
