import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models import Incident, Road, RoadStatus
from app.schemas.road import RoadOut, RoadStatsOut, RoadStatusOut
from app.services.intelligence import apply_freshness_decay_all
from app.services.weather import fetch_weather_for_coords
from app.utils.geo import haversine_km

router = APIRouter(prefix="/api/roads", tags=["Roads & GIS"])


def _serialize_road(road: Road, dist_km: Optional[float] = None) -> RoadOut:
    st = road.status_record
    return RoadOut(
        id=road.id,
        road_name=road.road_name,
        highway_code=road.highway_code,
        district=road.district,
        state=road.state,
        geometry=json.loads(road.geometry),
        center_lat=road.center_lat,
        center_lng=road.center_lng,
        length_km=road.length_km,
        elevation_m=road.elevation_m,
        near_water_body=road.near_water_body,
        water_body_name=road.water_body_name,
        is_demo_baseline=road.is_demo_baseline,
        status_info=RoadStatusOut.model_validate(st) if st else None,
        distance_km=round(dist_km, 2) if dist_km is not None else None,
    )


@router.get("", response_model=List[RoadOut])
def list_roads(
    status: Optional[str] = Query(None, description="Filter by ACCESSIBLE, CAUTION, BLOCKED, UNKNOWN"),
    state: Optional[str] = Query(None),
    district: Optional[str] = Query(None),
    q: Optional[str] = Query(None, description="Search by road name, highway, district, or state"),
    db: Session = Depends(get_db),
):
    apply_freshness_decay_all(db)
    query = db.query(Road).outerjoin(RoadStatus)

    if status:
        statuses = [s.strip().upper() for s in status.split(",") if s.strip()]
        query = query.filter(RoadStatus.status.in_(statuses))
    if state:
        query = query.filter(Road.state.ilike(f"%{state.strip()}%"))
    if district:
        query = query.filter(Road.district.ilike(f"%{district.strip()}%"))
    if q:
        term = f"%{q.strip()}%"
        query = query.filter(
            (Road.road_name.ilike(term))
            | (Road.highway_code.ilike(term))
            | (Road.district.ilike(term))
            | (Road.state.ilike(term))
        )

    roads = query.order_by(Road.id.asc()).all()
    return [_serialize_road(r) for r in roads]


@router.get("/stats", response_model=RoadStatsOut)
def get_road_stats(db: Session = Depends(get_db)):
    apply_freshness_decay_all(db)
    roads = db.query(Road).all()
    counts = {"ACCESSIBLE": 0, "CAUTION": 0, "BLOCKED": 0, "UNKNOWN": 0}
    for r in roads:
        st = r.status_record.status if r.status_record else "UNKNOWN"
        counts[st] = counts.get(st, 0) + 1

    active_incidents = (
        db.query(Incident)
        .filter(Incident.verification_status.in_(["reported", "under_review", "verified"]))
        .count()
    )
    verified_incidents = (
        db.query(Incident).filter(Incident.verification_status == "verified").count()
    )

    return RoadStatsOut(
        total_roads=len(roads),
        accessible_roads=counts["ACCESSIBLE"],
        caution_roads=counts["CAUTION"],
        blocked_roads=counts["BLOCKED"],
        unknown_roads=counts["UNKNOWN"],
        active_incidents=active_incidents,
        verified_incidents=verified_incidents,
    )


@router.get("/nearby", response_model=List[RoadOut])
def get_nearby_roads(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
    radius_km: float = Query(50.0, ge=1.0, le=500.0),
    db: Session = Depends(get_db),
):
    apply_freshness_decay_all(db)
    roads = db.query(Road).all()
    results = []
    for r in roads:
        d = haversine_km(lat, lng, r.center_lat, r.center_lng)
        if d <= radius_km:
            results.append((d, r))
    results.sort(key=lambda x: x[0])
    return [_serialize_road(r, d) for d, r in results]


@router.get("/{road_id}")
async def get_road_detail(road_id: int, db: Session = Depends(get_db)):
    apply_freshness_decay_all(db)
    road = db.get(Road, road_id)
    if not road:
        raise HTTPException(status_code=404, detail="Road not found")

    incidents = (
        db.query(Incident)
        .filter(Incident.road_id == road_id)
        .order_by(Incident.created_at.desc())
        .limit(20)
        .all()
    )
    weather = await fetch_weather_for_coords(road.center_lat, road.center_lng)

    return {
        "road": _serialize_road(road),
        "incidents": [
            {
                "id": inc.id,
                "incident_type": inc.incident_type,
                "title": inc.title,
                "severity": inc.severity,
                "reported_accessibility": inc.reported_accessibility,
                "verification_status": inc.verification_status,
                "water_level_cm": inc.water_level_cm,
                "obstructions": inc.obstructions,
                "observed_at": inc.observed_at.isoformat(),
                "ai_confidence": inc.ai_confidence,
            }
            for inc in incidents
        ],
        "weather": weather,
    }
