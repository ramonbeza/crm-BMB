"""Recibos de pagamento emitidos pelo escritório."""
from __future__ import annotations

import enum
import uuid
from datetime import date

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDMixin


class PaymentMethod(str, enum.Enum):
    especie = "especie"
    pix = "pix"
    cheque = "cheque"
    boleto = "boleto"
    transferencia = "transferencia"
    cartao = "cartao"
    outro = "outro"


PAYMENT_METHOD_LABELS: dict[str, str] = {
    "especie": "Espécie",
    "pix": "PIX",
    "cheque": "Cheque",
    "boleto": "Boleto",
    "transferencia": "Transferência bancária",
    "cartao": "Cartão",
    "outro": "Outro",
}


class PaymentReceipt(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "payment_receipts"
    __table_args__ = (sa.UniqueConstraint("receipt_year", "receipt_number", name="uq_receipt_year_number"),)

    receipt_year: Mapped[int] = mapped_column(sa.Integer, nullable=False)
    receipt_number: Mapped[int] = mapped_column(sa.Integer, nullable=False)

    client_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), sa.ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True
    )
    procedure_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), sa.ForeignKey("procedures.id", ondelete="SET NULL"), nullable=True, index=True
    )
    payer_name: Mapped[str] = mapped_column(sa.String(300), nullable=False)
    payer_document: Mapped[str | None] = mapped_column(sa.String(30), nullable=True)
    payment_date: Mapped[date] = mapped_column(sa.Date, nullable=False, index=True)
    payment_method: Mapped[str] = mapped_column(sa.String(20), nullable=False, default=PaymentMethod.pix)
    amount: Mapped[float] = mapped_column(sa.Numeric(12, 2), nullable=False)
    reference: Mapped[str] = mapped_column(sa.Text, nullable=False)
    issue_city: Mapped[str] = mapped_column(sa.String(100), nullable=False, default="Braço do Norte/SC")
    issue_date: Mapped[date] = mapped_column(sa.Date, nullable=False)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    client = relationship("Client", foreign_keys=[client_id])
    procedure = relationship("Procedure", foreign_keys=[procedure_id])

    @property
    def formatted_number(self) -> str:
        return f"BMB-REC-{self.receipt_year}-{self.receipt_number:04d}"
