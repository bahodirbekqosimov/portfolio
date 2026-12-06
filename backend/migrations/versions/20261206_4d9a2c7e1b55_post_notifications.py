"""post notifications: users.notify_new_posts and users.notifications_seen_at

Revision ID: 4d9a2c7e1b55
Revises: 8b3f2d6c1a97
"""

from alembic import op
import sqlalchemy as sa


revision = '4d9a2c7e1b55'
down_revision = '8b3f2d6c1a97'
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('notify_new_posts', sa.Boolean(), server_default=sa.true(), nullable=False))
        batch_op.add_column(sa.Column('notifications_seen_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_column('notifications_seen_at')
        batch_op.drop_column('notify_new_posts')
