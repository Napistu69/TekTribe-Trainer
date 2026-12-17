"""sync imprint schema: rename bond columns/tables, add care_states.imprint_quality and inventory_items

The bond -> imprint rename (2026-08) landed in app/models but was never captured in a
migration, so a database built from the migration chain cannot serve the current code:

  companions.bond_level                  -> imprint_level
  lockdown_states.min_bond_achieved      -> min_imprint_achieved
  bond_events / bond_delta               -> imprint_events / imprint_delta
  care_states.imprint_quality            -> missing entirely
  inventory_items                        -> table missing entirely

Revision ID: b7c1d2e3f4a5
Revises: a1b2c3d4e5f6
Create Date: 2026-12-17
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID


revision = 'b7c1d2e3f4a5'
down_revision = 'a1b2c3d4e5f6'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. companions.bond_level -> imprint_level
    op.alter_column('companions', 'bond_level', new_column_name='imprint_level')

    # 2. lockdown_states.min_bond_achieved -> min_imprint_achieved
    op.alter_column(
        'lockdown_states', 'min_bond_achieved', new_column_name='min_imprint_achieved'
    )

    # 3. bond_events -> imprint_events, bond_delta -> imprint_delta
    op.rename_table('bond_events', 'imprint_events')
    op.alter_column('imprint_events', 'bond_delta', new_column_name='imprint_delta')
    op.execute(
        "ALTER INDEX IF EXISTS ix_bond_events_companion_uuid "
        "RENAME TO ix_imprint_events_companion_uuid"
    )

    # 4. care_states.imprint_quality (present in model, never migrated)
    op.add_column(
        'care_states',
        sa.Column('imprint_quality', sa.Float(), nullable=False, server_default='1.0'),
    )

    # 5. inventory_items (present in model, never migrated)
    op.create_table(
        'inventory_items',
        sa.Column('uuid', UUID(as_uuid=True), nullable=False),
        sa.Column('user_id', sa.String(length=36), nullable=False),
        sa.Column('item_id', sa.String(length=50), nullable=False),
        sa.Column('quantity', sa.Integer(), nullable=False, server_default='0'),
        sa.Column(
            'updated_at',
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text('now()'),
        ),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ),
        sa.PrimaryKeyConstraint('uuid'),
        sa.UniqueConstraint('user_id', 'item_id', name='uq_user_item'),
    )
    op.create_index(
        op.f('ix_inventory_items_user_id'), 'inventory_items', ['user_id'], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f('ix_inventory_items_user_id'), table_name='inventory_items')
    op.drop_table('inventory_items')
    op.drop_column('care_states', 'imprint_quality')
    op.execute(
        "ALTER INDEX IF EXISTS ix_imprint_events_companion_uuid "
        "RENAME TO ix_bond_events_companion_uuid"
    )
    op.alter_column('imprint_events', 'imprint_delta', new_column_name='bond_delta')
    op.rename_table('imprint_events', 'bond_events')
    op.alter_column(
        'lockdown_states', 'min_imprint_achieved', new_column_name='min_bond_achieved'
    )
    op.alter_column('companions', 'imprint_level', new_column_name='bond_level')