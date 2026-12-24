from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field

from app.roles import ROLE_USER


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: str = ""


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: str = ROLE_USER
    created_at: datetime

    class Config:
        from_attributes = True


class ManagedUserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: str = ""
    role: str = ROLE_USER


class ManagedUserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    full_name: Optional[str] = None
    password: Optional[str] = Field(default=None, min_length=6)
    role: Optional[str] = None


class RouterCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    host: str = Field(min_length=1, max_length=255)
    api_port: int = Field(default=8728, ge=1, le=65535)
    username: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=1)


class RouterUpdate(BaseModel):
    name: Optional[str] = None
    host: Optional[str] = None
    api_port: Optional[int] = Field(default=None, ge=1, le=65535)
    username: Optional[str] = None


class RouterOut(BaseModel):
    id: int
    name: str
    host: str
    api_port: int
    username: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class AliasSet(BaseModel):
    mac_address: str
    alias: str = ""


class BlockDomainIn(BaseModel):
    domain: str
    category: str = ""


class DeviceBlockIn(BaseModel):
    domain: str
    mac_address: str
    ip_address: Optional[str] = None
    hostname: Optional[str] = None
    category: str = ""


class ForceReloginIn(BaseModel):
    mac_addresses: Optional[list[str]] = None
