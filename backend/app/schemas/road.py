from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel


class RoadStatusOut(BaseModel):
    status: str
    confidence_score: float
    evidence_count: int
    source_type: str
    reason: Optional[str] = None
    ai_explanation: Optional[str] = None
    last_verified_at: Optional[datetime] = None
    updated_at: datetime

    model_config = {"from_attributes": True}


class RoadOut(BaseModel):
    id: int
    road_name: str
    highway_code: Optional[str] = None
    district: str
    state: str
    geometry: Any
    center_lat: float
    center_lng: float
    length_km: float
    elevation_m: Optional[float] = None
    near_water_body: bool
    water_body_name: Optional[str] = None
    is_demo_baseline: bool
    status_info: Optional[RoadStatusOut] = None
    distance_km: Optional[float] = None


class RoadStatsOut(BaseModel):
    total_roads: int
    accessible_roads: int
    caution_roads: int
    blocked_roads: int
    unknown_roads: int
    active_incidents: int
    verified_incidents: int
