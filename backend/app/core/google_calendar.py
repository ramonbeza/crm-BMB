"""Sincronização de compromissos da agenda com o Google Calendar pessoal do responsável.

O evento é criado na agenda do usuário *responsável* (meeting.user_id), usando o
token OAuth dele — assim aparece na agenda pessoal dessa pessoa. Todas as funções
são "best effort": falha do Google nunca impede salvar o compromisso no CRM.
"""
from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import sqlalchemy as sa
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.integration import GoogleCalendarToken
from app.models.meeting import Meeting

logger = logging.getLogger(__name__)

GOOGLE_SCOPES = [
    "https://www.googleapis.com/auth/calendar.events",
    "openid",
    "https://www.googleapis.com/auth/userinfo.email",
]
TIMEZONE = "America/Sao_Paulo"
_BYDAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]

# Resultados possíveis
SYNCED = "synced"
NOT_CONNECTED = "not_connected"
ERROR = "error"


def _creds(token_row: GoogleCalendarToken) -> Credentials:
    return Credentials(
        token=token_row.access_token,
        refresh_token=token_row.refresh_token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.GOOGLE_CLIENT_ID,
        client_secret=settings.GOOGLE_CLIENT_SECRET,
        scopes=GOOGLE_SCOPES,
    )


def _recurrence(m: Meeting) -> list[str] | None:
    if not m.recurrence_type or m.recurrence_type == "none":
        return None
    parts: list[str]
    if m.recurrence_type == "daily":
        parts = ["FREQ=DAILY"]
    elif m.recurrence_type in ("weekly", "biweekly"):
        parts = ["FREQ=WEEKLY"]
        if m.recurrence_type == "biweekly":
            parts.append("INTERVAL=2")
        if m.recurrence_days:
            days = [_BYDAY[int(d)] for d in m.recurrence_days.split(",") if d.strip().isdigit() and int(d) < 7]
            if days:
                parts.append("BYDAY=" + ",".join(days))
    elif m.recurrence_type == "monthly":
        parts = ["FREQ=MONTHLY"]
    elif m.recurrence_type == "yearly":
        parts = ["FREQ=YEARLY"]
    else:
        return None
    if m.recurrence_end_date:
        parts.append(f"UNTIL={m.recurrence_end_date.strftime('%Y%m%d')}T235959Z")
    return ["RRULE:" + ";".join(parts)]


def _event_body(m: Meeting) -> dict[str, Any]:
    client_name = None
    if m.client:
        c = m.client
        client_name = (c.pf_data.name if c.pf_data else None) or (c.pj_data.company_name if c.pj_data else None)
    summary = f"[CRM] {m.subject}" + (f" — {client_name}" if client_name else "")
    start = m.scheduled_at
    end = start + timedelta(minutes=m.duration_minutes or 60)
    body: dict[str, Any] = {
        "summary": summary,
        "description": m.summary or "",
        "start": {"dateTime": start.isoformat(), "timeZone": TIMEZONE},
        "end": {"dateTime": end.isoformat(), "timeZone": TIMEZONE},
    }
    rec = _recurrence(m)
    if rec:
        body["recurrence"] = rec
    return body


async def _token_for(db: AsyncSession, user_id: uuid.UUID) -> GoogleCalendarToken | None:
    return (
        await db.execute(sa.select(GoogleCalendarToken).where(GoogleCalendarToken.user_id == user_id))
    ).scalar_one_or_none()


def _upsert_sync(creds: Credentials, calendar_id: str, event_id: str | None, body: dict[str, Any]) -> dict[str, Any]:
    service = build("calendar", "v3", credentials=creds, cache_discovery=False)
    if event_id:
        try:
            return service.events().update(calendarId=calendar_id, eventId=event_id, body=body).execute()
        except Exception as exc:  # evento apagado manualmente no Google → recria
            if getattr(getattr(exc, "resp", None), "status", None) not in (404, 410):
                raise
    return service.events().insert(calendarId=calendar_id, body=body).execute()


def _delete_sync(creds: Credentials, calendar_id: str, event_id: str) -> None:
    service = build("calendar", "v3", credentials=creds, cache_discovery=False)
    try:
        service.events().delete(calendarId=calendar_id, eventId=event_id).execute()
    except Exception as exc:
        if getattr(getattr(exc, "resp", None), "status", None) not in (404, 410):
            raise


async def _persist_refreshed(db: AsyncSession, token_row: GoogleCalendarToken, creds: Credentials) -> None:
    if creds.token and creds.token != token_row.access_token:
        token_row.access_token = creds.token
        if creds.expiry:
            expiry = creds.expiry if creds.expiry.tzinfo else creds.expiry.replace(tzinfo=timezone.utc)
            token_row.token_expiry = expiry
        db.add(token_row)


async def sync_meeting(db: AsyncSession, meeting: Meeting, owner_user_id: uuid.UUID | None = None) -> str:
    """Cria/atualiza o evento na agenda Google do responsável. Retorna SYNCED/NOT_CONNECTED/ERROR."""
    owner = owner_user_id or meeting.user_id
    if owner is None:
        return NOT_CONNECTED
    token_row = await _token_for(db, owner)
    if not token_row:
        return NOT_CONNECTED
    creds = _creds(token_row)
    try:
        event = await asyncio.to_thread(
            _upsert_sync, creds, token_row.calendar_id, meeting.google_event_id, _event_body(meeting)
        )
    except Exception:
        logger.exception("Falha ao sincronizar meeting %s com o Google Calendar", meeting.id)
        return ERROR
    meeting.google_event_id = event.get("id")
    db.add(meeting)
    await _persist_refreshed(db, token_row, creds)
    await db.flush()
    return SYNCED


async def remove_event(db: AsyncSession, owner_user_id: uuid.UUID | None, event_id: str | None) -> None:
    """Remove o evento da agenda Google do usuário indicado (silencioso em caso de falha)."""
    if not owner_user_id or not event_id:
        return
    token_row = await _token_for(db, owner_user_id)
    if not token_row:
        return
    creds = _creds(token_row)
    try:
        await asyncio.to_thread(_delete_sync, creds, token_row.calendar_id, event_id)
    except Exception:
        logger.exception("Falha ao remover evento %s do Google Calendar", event_id)
