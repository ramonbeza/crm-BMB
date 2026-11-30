import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, Field

from app.models.receipt import PaymentMethod


class ReceiptBase(BaseModel):
    client_id: uuid.UUID | None = None
    procedure_id: uuid.UUID | None = None
    payer_name: str = Field(min_length=2, max_length=300)
    payer_document: str | None = Field(default=None, max_length=30)
    payment_date: date
    payment_method: PaymentMethod = PaymentMethod.pix
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    reference: str = Field(min_length=2)
    issue_city: str = Field(default="Braço do Norte/SC", max_length=100)
    issue_date: date | None = None


class ReceiptCreate(ReceiptBase):
    pass


class ReceiptUpdate(BaseModel):
    client_id: uuid.UUID | None = None
    procedure_id: uuid.UUID | None = None
    payer_name: str | None = Field(default=None, min_length=2, max_length=300)
    payer_document: str | None = Field(default=None, max_length=30)
    payment_date: date | None = None
    payment_method: PaymentMethod | None = None
    amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    reference: str | None = Field(default=None, min_length=2)
    issue_city: str | None = Field(default=None, max_length=100)
    issue_date: date | None = None


class ReceiptRead(BaseModel):
    id: uuid.UUID
    formatted_number: str
    client_id: uuid.UUID | None
    procedure_id: uuid.UUID | None
    payer_name: str
    payer_document: str | None
    payment_date: date
    payment_method: str
    payment_method_label: str
    amount: Decimal
    reference: str
    issue_city: str
    issue_date: date
    created_at: datetime


class PaginatedReceipts(BaseModel):
    items: list[ReceiptRead]
    total: int
    page: int
    page_size: int
    pages: int
