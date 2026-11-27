from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class UserRegister(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    district: Optional[str] = None
    state: Optional[str] = "Assam"


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: "UserOut"


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(..., min_length=8, max_length=128)


class VerifyEmailRequest(BaseModel):
    token: str


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    verification_status: str
    email_verified: bool
    is_active: bool
    reliability_score: float
    district: Optional[str] = None
    state: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class UserProfileUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=120)
    district: Optional[str] = None
    state: Optional[str] = None


class UserPreferencesUpdate(BaseModel):
    notification_settings: Optional[dict] = None
    preferred_location: Optional[str] = None
    preferred_lat: Optional[float] = None
    preferred_lng: Optional[float] = None
    alert_radius_km: Optional[float] = Field(None, ge=1.0, le=500.0)
