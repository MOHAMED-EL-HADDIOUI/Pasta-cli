"""User request/response schemas."""

from datetime import datetime
from pydantic import BaseModel, EmailStr, Field


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    id: str
    email: str
    plan: str
    license_key: str | None = None
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MfaCode(BaseModel):
    code: str = Field(min_length=6, max_length=32)


class MfaVerify(MfaCode):
    challenge_token: str = Field(min_length=1, max_length=4096)


class MfaDisable(MfaCode):
    password: str = Field(min_length=1, max_length=128)
