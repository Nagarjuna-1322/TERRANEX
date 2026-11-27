from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class IncidentCreate(BaseModel):
    incident_type: str = Field(..., min_length=2, max_length=64)
    title: Optional[str] = Field(None, max_length=255)
    description: str = Field(..., min_length=5, max_length=3000)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    road_id: Optional[int] = None
    road_name_input: Optional[str] = Field(None, max_length=255)
    district: Optional[str] = Field(None, max_length=120)
    state: Optional[str] = Field(None, max_length=120)
    severity: Optional[str] = Field(None, pattern="^(low|moderate|high|critical)$")
    reported_accessibility: str = Field("CAUTION", pattern="^(ACCESSIBLE|CAUTION|BLOCKED|UNKNOWN)$")
    vehicle_passability: str = Field("light_vehicles_only", max_length=64)
    water_level_cm: Optional[float] = Field(None, ge=0.0, le=2000.0)
    obstructions: Optional[str] = Field(None, max_length=500)
    observed_at: Optional[datetime] = None
    client_report_id: Optional[str] = Field(None, max_length=128)


class OfflineSyncBatch(BaseModel):
    reports: List[IncidentCreate]


class EvidenceOut(BaseModel):
    id: int
    file_url: str
    file_type: str
    original_filename: str
    created_at: datetime

    model_config = {"from_attributes": True}


class IncidentReportOut(BaseModel):
    id: int
    user_id: int
    reported_condition: str
    water_level_cm: Optional[float] = None
    description: str
    evidence_url: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class VerificationLogOut(BaseModel):
    id: int
    admin_id: int
    action: str
    previous_status: Optional[str] = None
    new_status: str
    remarks: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class IncidentOut(BaseModel):
    id: int
    incident_type: str
    title: str
    description: str
    latitude: float
    longitude: float
    road_id: Optional[int] = None
    road_name_input: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
    severity: str
    reported_accessibility: str
    vehicle_passability: str
    water_level_cm: Optional[float] = None
    obstructions: Optional[str] = None
    verification_status: str
    parent_incident_id: Optional[int] = None
    ai_classification: Optional[str] = None
    ai_confidence: float
    ai_explanation: Optional[str] = None
    is_conflicting: bool
    created_by: int
    observed_at: datetime
    created_at: datetime
    updated_at: datetime
    evidence: List[EvidenceOut] = []
    reports: List[IncidentReportOut] = []
    verification_logs: List[VerificationLogOut] = []
    distance_km: Optional[float] = None

    model_config = {"from_attributes": True}
