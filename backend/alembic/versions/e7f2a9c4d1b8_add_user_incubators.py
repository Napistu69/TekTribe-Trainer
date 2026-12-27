"""add user_incubators and per-egg incubation fields

Revision ID: e7f2a9c4d1b8
Revises: d4e8a1c7b3f2
Create Date: 2026-12-27
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "e7f2a9c4d1b8"
down_revision = "d4e8a1c7b3f2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "user_incubators",
        sa.Column("uuid", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("incubator_type", sa.String(length=40), nullable=False),
        sa.Column("tier", sa.String(length=20), nullable=False),
        sa.Column("is_permanent", sa.Boolean(), nullable=False),
        sa.Column("uses_total", sa.Integer(), nullable=True),
        sa.Column("uses_remaining", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("current_egg_uuid", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("source", sa.String(length=20), nullable=False),
        sa.Column("acquired_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["current_egg_uuid"], ["eggs.uuid"]),
        sa.PrimaryKeyConstraint("uuid"),
    )
    op.create_index(
        op.f("ix_user_incubators_user_id"),
        "user_incubators",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        "uq_user_incubators_current_egg_uuid",
        "user_incubators",
        ["current_egg_uuid"],
        unique=True,
        postgresql_where=sa.text("current_egg_uuid IS NOT NULL"),
    )

    op.add_column(
        "eggs",
        sa.Column("incubator_uuid", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.add_column(
        "eggs",
        sa.Column("hatch_ready_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "eggs",
        sa.Column("applied_speed_multiplier", sa.Float(), nullable=True),
    )
    op.add_column(
        "eggs",
        sa.Column("applied_imprint_bonus", sa.Float(), nullable=True),
    )
    op.add_column(
        "eggs",
        sa.Column("applied_rarity_upgrade_chance", sa.Float(), nullable=True),
    )
    op.create_foreign_key(
        "fk_eggs_incubator_uuid_user_incubators",
        "eggs",
        "user_incubators",
        ["incubator_uuid"],
        ["uuid"],
    )
    op.create_index(
        op.f("ix_eggs_incubator_uuid"),
        "eggs",
        ["incubator_uuid"],
        unique=False,
    )

    op.execute(
        sa.text(
            """
            INSERT INTO user_incubators (
                uuid, user_id, incubator_type, tier, is_permanent,
                uses_total, uses_remaining, status, current_egg_uuid,
                source, acquired_at, updated_at
            )
            SELECT
                gen_random_uuid(),
                users.id,
                'hearth_permanent',
                'starter',
                TRUE,
                NULL,
                NULL,
                'idle',
                NULL,
                'starter',
                NOW(),
                NOW()
            FROM users
            WHERE NOT EXISTS (
                SELECT 1
                FROM user_incubators
                WHERE user_incubators.user_id = users.id
                  AND user_incubators.incubator_type = 'hearth_permanent'
            )
            """
        )
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_eggs_incubator_uuid"), table_name="eggs")
    op.drop_constraint(
        "fk_eggs_incubator_uuid_user_incubators", "eggs", type_="foreignkey"
    )
    op.drop_column("eggs", "applied_rarity_upgrade_chance")
    op.drop_column("eggs", "applied_imprint_bonus")
    op.drop_column("eggs", "applied_speed_multiplier")
    op.drop_column("eggs", "hatch_ready_at")
    op.drop_column("eggs", "incubator_uuid")
    op.drop_index(
        "uq_user_incubators_current_egg_uuid", table_name="user_incubators"
    )
    op.drop_index(op.f("ix_user_incubators_user_id"), table_name="user_incubators")
    op.drop_table("user_incubators")
