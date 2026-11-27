from typing import Optional
from pydantic import BaseModel, Field


class AdminVerifyRequest(BaseModel):
    action: str = Field(..., pattern="^(verify|reject|under_review|resolve|mark_duplicate)$")
    remarks: Optional[str] = Field(None, max_length=1000)
    parent_incident_id: Optional[int] = None
    override_road_status: Optional[str] = Field(None, pattern="^(ACCESSIBLE|CAUTION|BLOCKED|UNKNOWN)$")


class AdminUserUpdate(BaseModel):
    role: Optional[str] = Field(None, pattern="^(public_user|verified_reporter|admin)$")
    verification_status: Optional[str] = Field(None, pattern="^(unverified|pending|verified|suspended)$")
    is_active: Optional[bool] = None
    reliability_score: Optional[float] = Field(None, ge=0.0, le=1.0)


class SystemSettingUpdate(BaseModel):
    value: str = Field(..., min_length=1, max_length=255)


class RouteRequest(BaseModel):
    start_lat: float = Field(..., ge=-90.0, le=90.0)
    start_lng: float = Field(..., ge=-180.0, le=180.0)
    end_lat: float = Field(..., ge=-90.0, le=90.0)
    end_lng: float = Field(..., ge=-180.0, le=180.0)
    start_name: Optional[str] = "Origin"
    end_name: Optional[str] = "Destination"
    avoid_caution: bool = False
