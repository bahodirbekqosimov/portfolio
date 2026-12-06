"""media.autoplay: a video plays by itself like a GIF

Revision ID: 6f1b3d8a2c40
Revises: 4d9a2c7e1b55
"""

from alembic import op
import sqlalchemy as sa


revision = '6f1b3d8a2c40'
down_revision = '4d9a2c7e1b55'
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table('media', schema=None) as batch_op:
        batch_op.add_column(sa.Column('autoplay', sa.Boolean(), server_default=sa.false(), nullable=False))
    # Yuklangan stikerlar (kichik .webm videolar) avvalgidek o'zi o'ynashda davom etadi.
    op.execute(
        "UPDATE media SET autoplay = true "
        "WHERE kind = 'video' AND mime = 'video/webm' AND size IS NOT NULL AND size <= 2097152"
    )


def downgrade() -> None:
    with op.batch_alter_table('media', schema=None) as batch_op:
        batch_op.drop_column('autoplay')
