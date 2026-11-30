from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import InternalOnly, get_session
from app.core import google_calendar
from app.crud.meeting import crud_meeting
from app.models.meeting import Meeting
from app.schemas.meeting import MeetingCreate, MeetingRead, MeetingUpdate, PaginatedMeetings

router = APIRouter()


async def _sync_and_read(db: AsyncSession, m: Meeting, prev_owner: UUID | None = None) -> MeetingRead:
    """Mantém o evento na agenda Google do responsável alinhado com o compromisso."""
    sync_status: str | None = None
    owner_changed = prev_owner is not None and prev_owner != m.user_id
    if m.google_event_id and (owner_changed or m.status == "cancelada"):
        await google_calendar.remove_event(db, prev_owner or m.user_id, m.google_event_id)
        m.google_event_id = None
    if m.user_id and m.status != "cancelada":
        sync_status = await google_calendar.sync_meeting(db, m)
    read = crud_meeting._to_read(m)
    read.google_sync = sync_status
    return read


@router.get("", response_model=PaginatedMeetings)
async def list_meetings(
    _: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=1000),
    date_from: datetime | None = Query(None),
    date_to: datetime | None = Query(None),
    user_id: UUID | None = Query(None),
    client_id: UUID | None = Query(None),
):
    return await crud_meeting.list_paginated(
        db, page=page, page_size=page_size,
        date_from=date_from, date_to=date_to, user_id=user_id, client_id=client_id,
    )


@router.post("", response_model=MeetingRead, status_code=status.HTTP_201_CREATED)
async def create_meeting(
    body: MeetingCreate,
    current_user: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
):
    created = await crud_meeting.create_meeting(db, obj_in=body, created_by_id=current_user.id)
    m = await crud_meeting.get_full(db, created.id)
    return await _sync_and_read(db, m)


@router.get("/{meeting_id}", response_model=MeetingRead)
async def get_meeting(
    meeting_id: UUID,
    _: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
):
    m = await crud_meeting.get_full(db, meeting_id)
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reunião não encontrada")
    return crud_meeting._to_read(m)


@router.put("/{meeting_id}", response_model=MeetingRead)
async def update_meeting(
    meeting_id: UUID,
    body: MeetingUpdate,
    _: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
):
    m = await crud_meeting.get_full(db, meeting_id)
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reunião não encontrada")
    prev_owner = m.user_id
    await crud_meeting.update_meeting(db, db_obj=m, obj_in=body)
    m = await crud_meeting.get_full(db, meeting_id)
    return await _sync_and_read(db, m, prev_owner=prev_owner)


@router.delete("/{meeting_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_meeting(
    meeting_id: UUID,
    _: InternalOnly,
    db: Annotated[AsyncSession, Depends(get_session)],
):
    m = await crud_meeting.get_full(db, meeting_id)
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reunião não encontrada")
    await google_calendar.remove_event(db, m.user_id, m.google_event_id)
    await db.delete(m)
    await db.flush()
