import math
from datetime import date
from typing import Annotated
from uuid import UUID

import sqlalchemy as sa
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import InternalOnly, get_session
from app.core.receipt_pdf import generate_receipt_docx, generate_receipt_pdf
from app.models.receipt import PAYMENT_METHOD_LABELS, PaymentReceipt
from app.schemas.receipt import PaginatedReceipts, ReceiptCreate, ReceiptRead, ReceiptUpdate

router = APIRouter()


def _to_read(r: PaymentReceipt) -> ReceiptRead:
    return ReceiptRead(
        id=r.id,
        formatted_number=r.formatted_number,
        client_id=r.client_id,
        procedure_id=r.procedure_id,
        payer_name=r.payer_name,
        payer_document=r.payer_document,
        payment_date=r.payment_date,
        payment_method=r.payment_method,
        payment_method_label=PAYMENT_METHOD_LABELS.get(r.payment_method, r.payment_method),
        amount=r.amount,
        reference=r.reference,
        issue_city=r.issue_city,
        issue_date=r.issue_date,
        created_at=r.created_at,
    )


async def _get_or_404(db: AsyncSession, receipt_id: UUID) -> PaymentReceipt:
    r = await db.scalar(sa.select(PaymentReceipt).where(PaymentReceipt.id == receipt_id))
    if not r:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recibo não encontrado")
    return r


@router.get("", response_model=PaginatedReceipts)
async def list_receipts(
    _: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: str | None = Query(None),
    client_id: UUID | None = Query(None),
):
    q = sa.select(PaymentReceipt)
    if search:
        term = f"%{search.strip()}%"
        q = q.where(sa.or_(
            PaymentReceipt.payer_name.ilike(term),
            PaymentReceipt.reference.ilike(term),
            PaymentReceipt.payer_document.ilike(term),
            sa.func.format("BMB-REC-%s-%s", PaymentReceipt.receipt_year,
                           sa.func.lpad(sa.cast(PaymentReceipt.receipt_number, sa.String), 4, "0")).ilike(term),
        ))
    if client_id:
        q = q.where(PaymentReceipt.client_id == client_id)

    total = (await db.execute(sa.select(sa.func.count()).select_from(q.subquery()))).scalar_one()
    rows = (
        await db.execute(
            q.order_by(PaymentReceipt.receipt_year.desc(), PaymentReceipt.receipt_number.desc())
            .offset((page - 1) * page_size).limit(page_size)
        )
    ).scalars().all()
    return PaginatedReceipts(
        items=[_to_read(r) for r in rows], total=total, page=page, page_size=page_size,
        pages=math.ceil(total / page_size) if total else 0,
    )


@router.post("", response_model=ReceiptRead, status_code=status.HTTP_201_CREATED)
async def create_receipt(
    body: ReceiptCreate,
    current_user: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
):
    year = date.today().year
    last = await db.scalar(
        sa.select(sa.func.max(PaymentReceipt.receipt_number)).where(PaymentReceipt.receipt_year == year)
    )
    data = body.model_dump()
    data["issue_date"] = data["issue_date"] or date.today()
    r = PaymentReceipt(**data, receipt_year=year, receipt_number=(last or 0) + 1, created_by_id=current_user.id)
    db.add(r)
    await db.flush()
    await db.refresh(r)
    return _to_read(r)


@router.get("/{receipt_id}", response_model=ReceiptRead)
async def get_receipt(
    receipt_id: UUID,
    _: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
):
    return _to_read(await _get_or_404(db, receipt_id))


@router.put("/{receipt_id}", response_model=ReceiptRead)
async def update_receipt(
    receipt_id: UUID,
    body: ReceiptUpdate,
    _: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
):
    r = await _get_or_404(db, receipt_id)
    clearable = ("client_id", "procedure_id", "payer_document")
    for field, value in body.model_dump(exclude_unset=True).items():
        if value is None and field not in clearable:
            continue
        setattr(r, field, value)
    db.add(r)
    await db.flush()
    await db.refresh(r)
    return _to_read(r)


@router.delete("/{receipt_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_receipt(
    receipt_id: UUID,
    _: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
):
    r = await _get_or_404(db, receipt_id)
    await db.delete(r)
    await db.flush()


def _doc_kwargs(r: PaymentReceipt) -> dict:
    return dict(
        formatted_number=r.formatted_number,
        payer_name=r.payer_name,
        payer_document=r.payer_document,
        payment_date=r.payment_date,
        payment_method_label=PAYMENT_METHOD_LABELS.get(r.payment_method, r.payment_method),
        is_cheque=r.payment_method == "cheque",
        amount=r.amount,
        reference=r.reference,
        issue_city=r.issue_city,
        issue_date=r.issue_date,
    )


@router.get("/{receipt_id}/pdf", summary="Baixar recibo em PDF")
async def download_receipt_pdf(
    receipt_id: UUID,
    _: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
):
    r = await _get_or_404(db, receipt_id)
    return Response(
        content=generate_receipt_pdf(**_doc_kwargs(r)),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{r.formatted_number}.pdf"'},
    )


@router.get("/{receipt_id}/docx", summary="Baixar recibo em Word")
async def download_receipt_docx(
    receipt_id: UUID,
    _: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
):
    r = await _get_or_404(db, receipt_id)
    return Response(
        content=generate_receipt_docx(**_doc_kwargs(r)),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{r.formatted_number}.docx"'},
    )
