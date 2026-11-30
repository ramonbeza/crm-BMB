"""recibos de pagamento

Revision ID: 027
Revises: 026
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision = "027"
down_revision = "026"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "payment_receipts",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("receipt_year", sa.Integer, nullable=False),
        sa.Column("receipt_number", sa.Integer, nullable=False),
        sa.Column("client_id", UUID(as_uuid=True), sa.ForeignKey("clients.id", ondelete="SET NULL"), nullable=True),
        sa.Column("procedure_id", UUID(as_uuid=True), sa.ForeignKey("procedures.id", ondelete="SET NULL"), nullable=True),
        sa.Column("payer_name", sa.String(300), nullable=False),
        sa.Column("payer_document", sa.String(30), nullable=True),
        sa.Column("payment_date", sa.Date, nullable=False),
        sa.Column("payment_method", sa.String(20), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("reference", sa.Text, nullable=False),
        sa.Column("issue_city", sa.String(100), nullable=False),
        sa.Column("issue_date", sa.Date, nullable=False),
        sa.Column("created_by_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("receipt_year", "receipt_number", name="uq_receipt_year_number"),
    )
    op.create_index("ix_payment_receipts_client_id", "payment_receipts", ["client_id"])
    op.create_index("ix_payment_receipts_procedure_id", "payment_receipts", ["procedure_id"])
    op.create_index("ix_payment_receipts_payment_date", "payment_receipts", ["payment_date"])


def downgrade() -> None:
    op.drop_table("payment_receipts")
