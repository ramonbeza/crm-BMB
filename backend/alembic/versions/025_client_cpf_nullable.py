"""CPF opcional no cadastro de cliente PF

Revision ID: 025
Revises: 024
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa

revision = "025"
down_revision = "024"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column("clients_pf", "cpf", existing_type=sa.String(14), nullable=True)


def downgrade() -> None:
    op.alter_column("clients_pf", "cpf", existing_type=sa.String(14), nullable=False)
