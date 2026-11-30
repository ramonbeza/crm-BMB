import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, EmailStr, field_validator

from app.models.client import ClientType


def _empty_str_to_none(v: object) -> object:
    """Converte string vazia para None (útil para campos opcionais vindos do frontend)."""
    if isinstance(v, str) and v.strip() == "":
        return None
    return v


OptionalEmail = Annotated[EmailStr | None, BeforeValidator(_empty_str_to_none)]
OptionalStr = Annotated[str | None, BeforeValidator(_empty_str_to_none)]


def _none_to_empty(v: object) -> object:
    return "" if v is None else v


# Telefone é opcional: aceita null/"" e guarda "" (coluna phone é NOT NULL)
OptionalPhone = Annotated[str, BeforeValidator(_none_to_empty)]


# ── PF ────────────────────────────────────────────────────────────────────────

class ClientPFData(BaseModel):
    name: str
    cpf: OptionalStr = None
    birth_date: date | None = None
    civil_status: OptionalStr = None
    rg: OptionalStr = None
    cnh: OptionalStr = None
    address: OptionalStr = None

    @field_validator("cpf")
    @classmethod
    def cpf_format(cls, v: str | None) -> str | None:
        if v is None:
            return None
        digits = "".join(c for c in v if c.isdigit())
        if len(digits) != 11:
            raise ValueError("CPF deve conter 11 dígitos")
        return f"{digits[:3]}.{digits[3:6]}.{digits[6:9]}-{digits[9:]}"


class ClientPFCreate(BaseModel):
    client_type: Literal[ClientType.PF] = ClientType.PF
    phone: OptionalPhone = ""
    email: OptionalEmail = None
    notes: OptionalStr = None
    pf_data: ClientPFData


class ClientPFUpdate(BaseModel):
    phone: OptionalStr = None
    email: OptionalEmail = None
    notes: OptionalStr = None
    pf_data: ClientPFData | None = None


class ClientPFRead(BaseModel):
    id: uuid.UUID
    client_type: str
    phone: str
    email: str | None
    notes: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    pf_data: ClientPFData | None

    model_config = {"from_attributes": True}


# ── PJ ────────────────────────────────────────────────────────────────────────

class ClientPJData(BaseModel):
    company_name: str
    cnpj: str
    address: str | None = None

    @field_validator("cnpj")
    @classmethod
    def cnpj_format(cls, v: str) -> str:
        digits = "".join(c for c in v if c.isdigit())
        if len(digits) != 14:
            raise ValueError("CNPJ deve conter 14 dígitos")
        return f"{digits[:2]}.{digits[2:5]}.{digits[5:8]}/{digits[8:12]}-{digits[12:]}"


class ClientPJCreate(BaseModel):
    client_type: Literal[ClientType.PJ] = ClientType.PJ
    phone: OptionalPhone = ""
    email: OptionalEmail = None
    notes: OptionalStr = None
    pj_data: ClientPJData


class ClientPJUpdate(BaseModel):
    phone: OptionalStr = None
    email: OptionalEmail = None
    notes: OptionalStr = None
    pj_data: ClientPJData | None = None


class ClientPJRead(BaseModel):
    id: uuid.UUID
    client_type: str
    phone: str
    email: str | None
    notes: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    pj_data: ClientPJData | None

    model_config = {"from_attributes": True}


# ── Genérico (para listagens) ─────────────────────────────────────────────────

class ClientListItem(BaseModel):
    id: uuid.UUID
    client_type: str
    phone: str
    email: str | None
    is_active: bool
    created_at: datetime
    # Nome display (nome PF ou razão social PJ)
    display_name: str
    document: str

    model_config = {"from_attributes": True}


class PaginatedClients(BaseModel):
    items: list[ClientListItem]
    total: int
    page: int
    page_size: int
    pages: int
