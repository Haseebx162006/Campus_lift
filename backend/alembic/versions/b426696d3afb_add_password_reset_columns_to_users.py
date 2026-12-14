"""add_password_reset_columns_to_users

Revision ID: b426696d3afb
Revises: ef5bfdab7a24
Create Date: 2026-12-13 21:11:32.020339

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mssql


# revision identifiers, used by Alembic.
revision: str = 'b426696d3afb'
down_revision: Union[str, Sequence[str], None] = 'ef5bfdab7a24'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('users', sa.Column('password_reset_token_hash', sa.CHAR(length=64), nullable=True))
    op.add_column('users', sa.Column('password_reset_expires_at', mssql.DATETIME2(precision=3), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('users', 'password_reset_expires_at')
    op.drop_column('users', 'password_reset_token_hash')
