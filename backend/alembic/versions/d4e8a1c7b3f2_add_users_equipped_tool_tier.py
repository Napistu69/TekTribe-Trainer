"""add nullable users.equipped_tool_tier

Pickaxe equip state previously lived only in Redis (`world:tool:{user_id}`).
A Redis flush or process restart dropped the player's chosen Stone/Metal/Tek
tier. Persist the equipped tier on users so Fly deploys and cache clears keep
the selection. The column is nullable so existing rows stay valid; application
reads fall back to Redis, then the best owned pickaxe.

Revision ID: d4e8a1c7b3f2
Revises: c8e1f4a2b6d0
Create Date: 2026-12-23
"""
from alembic import op
import sqlalchemy as sa


revision = "d4e8a1c7b3f2"
down_revision = "c8e1f4a2b6d0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("equipped_tool_tier", sa.String(length=32), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "equipped_tool_tier")
