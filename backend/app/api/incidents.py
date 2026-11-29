import os
import secrets
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.models import (
    Incident,
    IncidentEvidence,
    IncidentReport,
    Notification,
    Road,
    User,
)
from app.schemas.incident import IncidentCreate, IncidentOut, OfflineSyncBatch
from app.services.intelligence import (
    calculate_confidence_score,
    classify_incident_text,
    detect_conflicting_reports,
    find_duplicate_incident,
    refresh_road_status_from_incidents,
)
from app.services.supabase_client import upload_to_supabase_storage
from app.services.ws_manager import ws_manager
from app.utils.geo import haversine_km

settings = get_settings()
router = APIRouter(prefix="/api/incidents", tags=["Incidents & Reporting"])

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".mp4"}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp", "video/mp4"}


def _find_nearest_road(db: Session, lat: float, lng: float, max_km: float = 15.0) -> Optional[Road]:
    roads = db.query(Road).all()
    best_road = None
    best_dist = max_km
    for r in roads:
        d = haversine_km(lat, lng, r.center_lat, r.center_lng)
        if d <= best_dist:
            best_dist = d
            best_road = r
    return best_road


def _notify_users_for_incident(db: Session, incident: Incident) -> None:
    if incident.reported_accessibility not in ("BLOCKED", "CAUTION") and incident.severity not in ("high", "critical"):
        return
    users = db.query(User).filter(User.is_active.is_(True)).all()
    for u in users:
        if u.id == incident.created_by and u.role != "admin":
            continue
        dedupe = f"inc-{incident.id}-user-{u.id}-{incident.verification_status}"
        exists = db.query(Notification).filter(Notification.dedupe_key == dedupe).first()
        if exists:
            continue
        db.add(
            Notification(
                user_id=u.id,
                title=f"{incident.reported_accessibility}: {incident.incident_type}",
                message=f"{incident.title} ({incident.district or 'NE Region'})",
                notification_type="road_alert",
                incident_id=incident.id,
                road_id=incident.road_id,
                dedupe_key=dedupe,
            )
        )


async def _process_report_submission(
    db: Session,
    payload: IncidentCreate,
    current_user: User,
) -> tuple[Incident, bool]:
    """Core pipeline: idempotency check, AI classification, duplicate/conflict detection, confidence, road update."""
    if payload.client_report_id:
        existing_rep = (
            db.query(IncidentReport)
            .filter(IncidentReport.client_report_id == payload.client_report_id)
            .first()
        )
        if existing_rep:
            inc = db.get(Incident, existing_rep.incident_id)
            if inc:
                return inc, True

    road_id = payload.road_id
    road = db.get(Road, road_id) if road_id else _find_nearest_road(db, payload.latitude, payload.longitude)
    if road:
        road_id = road.id

    ai_cat, ai_prob, est_sev = classify_incident_text(payload.description, payload.incident_type)
    severity = payload.severity or est_sev
    observed_at = payload.observed_at or datetime.now(timezone.utc)

    # Check duplicate cluster
    dup_parent = find_duplicate_incident(db, payload.latitude, payload.longitude, payload.incident_type)
    if dup_parent:
        db.add(
            IncidentReport(
                incident_id=dup_parent.id,
                user_id=current_user.id,
                reported_condition=payload.reported_accessibility,
                water_level_cm=payload.water_level_cm,
                description=payload.description,
                latitude=payload.latitude,
                longitude=payload.longitude,
                client_report_id=payload.client_report_id,
            )
        )
        db.flush()
        corrob = db.query(IncidentReport).filter(IncidentReport.incident_id == dup_parent.id).count()
        dup_parent.ai_confidence = calculate_confidence_score(
            observed_at=observed_at,
            corroborating_count=corrob,
            reporter_reliability=current_user.reliability_score,
            has_evidence=len(dup_parent.evidence) > 0,
            verification_status=dup_parent.verification_status,
            is_conflicting=dup_parent.is_conflicting,
            ai_match_prob=ai_prob,
        )
        if road_id:
            refresh_road_status_from_incidents(db, road_id)
        db.commit()
        db.refresh(dup_parent)
        await ws_manager.broadcast("incident_corroborated", {"incident_id": dup_parent.id, "road_id": road_id})
        return dup_parent, False

    is_conflict = detect_conflicting_reports(db, road_id, payload.reported_accessibility)
    initial_ver_status = "verified" if current_user.role == "admin" else (
        "under_review" if is_conflict or current_user.role == "verified_reporter" else "reported"
    )

    conf = calculate_confidence_score(
        observed_at=observed_at,
        corroborating_count=1,
        reporter_reliability=current_user.reliability_score,
        has_evidence=False,
        verification_status=initial_ver_status,
        is_conflicting=is_conflict,
        ai_match_prob=ai_prob,
    )

    title = payload.title or f"{payload.incident_type} on {payload.road_name_input or (road.road_name if road else 'Reported Road')}"
    explanation = (
        f"AI classified as {ai_cat} ({ai_prob * 100:.0f}% match). "
        + ("Conflicting recent reports detected; flagged for authority review." if is_conflict else "Awaiting additional corroboration or verification.")
    )

    inc = Incident(
        incident_type=payload.incident_type,
        title=title[:255],
        description=payload.description,
        latitude=payload.latitude,
        longitude=payload.longitude,
        road_id=road_id,
        road_name_input=payload.road_name_input or (road.road_name if road else None),
        district=payload.district or (road.district if road else None),
        state=payload.state or (road.state if road else "Assam"),
        severity=severity,
        reported_accessibility=payload.reported_accessibility,
        vehicle_passability=payload.vehicle_passability,
        water_level_cm=payload.water_level_cm,
        obstructions=payload.obstructions,
        verification_status=initial_ver_status,
        ai_classification=ai_cat,
        ai_confidence=conf,
        ai_explanation=explanation,
        is_conflicting=is_conflict,
        created_by=current_user.id,
        observed_at=observed_at,
    )
    db.add(inc)
    db.flush()

    db.add(
        IncidentReport(
            incident_id=inc.id,
            user_id=current_user.id,
            reported_condition=payload.reported_accessibility,
            water_level_cm=payload.water_level_cm,
            description=payload.description,
            latitude=payload.latitude,
            longitude=payload.longitude,
            client_report_id=payload.client_report_id,
        )
    )
    db.flush()

    if road_id:
        refresh_road_status_from_incidents(db, road_id)
    _notify_users_for_incident(db, inc)
    db.commit()
    db.refresh(inc)

    await ws_manager.broadcast(
        "incident_created",
        {
            "incident_id": inc.id,
            "road_id": road_id,
            "status": inc.reported_accessibility,
            "incident_type": inc.incident_type,
        },
    )
    return inc, False


@router.get("", response_model=List[IncidentOut])
def list_incidents(
    category: Optional[str] = Query(None),
    verification_status: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    district: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    query = db.query(Incident)
    if category:
        cats = [c.strip() for c in category.split(",") if c.strip()]
        query = query.filter(Incident.incident_type.in_(cats))
    if verification_status:
        query = query.filter(Incident.verification_status == verification_status)
    if severity:
        query = query.filter(Incident.severity == severity)
    if district:
        query = query.filter(Incident.district.ilike(f"%{district.strip()}%"))
    return query.order_by(Incident.created_at.desc()).limit(limit).all()


@router.get("/nearby", response_model=List[IncidentOut])
def nearby_incidents(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
    radius_km: float = Query(50.0, ge=1.0, le=500.0),
    db: Session = Depends(get_db),
):
    all_inc = (
        db.query(Incident)
        .filter(Incident.verification_status.in_(["reported", "under_review", "verified"]))
        .all()
    )
    matched = []
    for inc in all_inc:
        d = haversine_km(lat, lng, inc.latitude, inc.longitude)
        if d <= radius_km:
            out = IncidentOut.model_validate(inc)
            out.distance_km = round(d, 2)
            matched.append((d, out))
    matched.sort(key=lambda x: x[0])
    return [m[1] for m in matched]


@router.post("", response_model=IncidentOut, status_code=status.HTTP_201_CREATED)
async def create_incident(
    payload: IncidentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inc, _ = await _process_report_submission(db, payload, current_user)
    return inc


@router.post("/sync-offline")
async def sync_offline_reports(
    batch: OfflineSyncBatch,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    results = []
    for rep in batch.reports:
        inc, was_dup = await _process_report_submission(db, rep, current_user)
        results.append(
            {
                "client_report_id": rep.client_report_id,
                "incident_id": inc.id,
                "deduplicated": was_dup,
                "verification_status": inc.verification_status,
            }
        )
    return {"synced_count": len(results), "results": results}


@router.post("/{incident_id}/evidence")
async def upload_evidence(
    incident_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inc = db.get(Incident, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")

    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS or file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported file type. Allowed: JPG, PNG, WEBP, MP4")

    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(status_code=400, detail=f"File exceeds {settings.MAX_UPLOAD_SIZE_MB} MB limit")

    safe_name = f"inc_{incident_id}_{secrets.token_hex(8)}{ext}"
    supabase_url = await upload_to_supabase_storage(
        object_path=f"incidents/{incident_id}/{safe_name}",
        content=content,
        content_type=file.content_type or "image/jpeg",
    )

    if supabase_url:
        file_url = supabase_url
    else:
        os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
        upload_root = os.path.realpath(settings.UPLOAD_DIR)
        dest_path = os.path.realpath(os.path.join(upload_root, safe_name))
        if os.path.commonpath([upload_root, dest_path]) != upload_root:
            raise HTTPException(status_code=400, detail="Invalid upload path")
        with open(dest_path, "wb") as f:
            f.write(content)
        file_url = f"/uploads/{safe_name}"
    ev = IncidentEvidence(
        incident_id=incident_id,
        file_url=file_url,
        file_type=file.content_type or "image/jpeg",
        original_filename=os.path.basename(file.filename or safe_name),
        uploaded_by=current_user.id,
    )
    db.add(ev)
    db.flush()

    if inc.road_id:
        refresh_road_status_from_incidents(db, inc.road_id)
    db.commit()
    db.refresh(ev)
    return {"id": ev.id, "file_url": ev.file_url, "file_type": ev.file_type}


@router.get("/{incident_id}", response_model=IncidentOut)
def get_incident(incident_id: int, db: Session = Depends(get_db)):
    inc = db.get(Incident, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    return inc
