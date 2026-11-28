"""emoji sections: emoji_sections table and emojis.section_id

Revision ID: 8b3f2d6c1a97
Revises: 5e1a7c3b9d24
"""

from alembic import op
import sqlalchemy as sa


revision = '8b3f2d6c1a97'
down_revision = '5e1a7c3b9d24'
branch_labels = None
depends_on = None

IdType = sa.BigInteger().with_variant(sa.Integer(), 'sqlite')


def upgrade() -> None:
    op.create_table(
        'emoji_sections',
        sa.Column('id', IdType, nullable=False),
        sa.Column('name', sa.String(length=50), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_emoji_sections')),
        sa.UniqueConstraint('name', name=op.f('uq_emoji_sections_name')),
    )
    with op.batch_alter_table('emojis', schema=None) as batch_op:
        batch_op.add_column(sa.Column('section_id', IdType, nullable=True))
        batch_op.create_index(batch_op.f('ix_emojis_section_id'), ['section_id'], unique=False)
        batch_op.create_foreign_key(
            batch_op.f('fk_emojis_section_id_emoji_sections'),
            'emoji_sections',
            ['section_id'],
            ['id'],
            ondelete='SET NULL',
        )


def downgrade() -> None:
    with op.batch_alter_table('emojis', schema=None) as batch_op:
        batch_op.drop_constraint(batch_op.f('fk_emojis_section_id_emoji_sections'), type_='foreignkey')
        batch_op.drop_index(batch_op.f('ix_emojis_section_id'))
        batch_op.drop_column('section_id')
    op.drop_table('emoji_sections')
