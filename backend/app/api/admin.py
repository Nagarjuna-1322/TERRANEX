from collections import Counter
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.api.deps import require_admin
from app.core.database import get_db
from app.models import (
    AuditLog,
    Incident,
    Notification,
    Road,
    RoadStatus,
    SystemSetting,
    User,
    VerificationLog,
)
from app.schemas.admin import AdminUserUpdate, AdminVerifyRequest, SystemSettingUpdate
from app.schemas.auth import UserOut
from app.services.intelligence import refresh_road_status_from_incidents
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/admin", tags=["Administration"])


@router.get("/analytics")
def get_admin_analytics(
    district: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    inc_query = db.query(Incident)
    if district:
        inc_query = inc_query.filter(Incident.district.ilike(f"%{district.strip()}%"))
    if category:
        inc_query = inc_query.filter(Incident.incident_type == category)

    incidents = inc_query.all()
    total = len(incidents)
    verified = sum(1 for i in incidents if i.verification_status == "verified")
    pending = sum(1 for i in incidents if i.verification_status in ("reported", "under_review"))
    rejected = sum(1 for i in incidents if i.verification_status == "rejected")
    conflicting = sum(1 for i in incidents if i.is_conflicting)

    by_category = dict(Counter(i.incident_type for i in incidents))
    by_district = dict(Counter((i.district or "Unspecified") for i in incidents))
    by_severity = dict(Counter(i.severity for i in incidents))

    roads = db.query(Road).all()
    road_dist = {"ACCESSIBLE": 0, "CAUTION": 0, "BLOCKED": 0, "UNKNOWN": 0}
    for r in roads:
        st = r.status_record.status if r.status_record else "UNKNOWN"
        road_dist[st] = road_dist.get(st, 0) + 1

    # Average verification time (minutes) for verified incidents with logs
    ver_logs = db.query(VerificationLog).filter(VerificationLog.new_status == "verified").all()
    ver_times = []
    for log in ver_logs:
        inc = db.get(Incident, log.incident_id)
        if inc:
            t1 = inc.created_at if inc.created_at.tzinfo else inc.created_at.replace(tzinfo=timezone.utc)
            t2 = log.created_at if log.created_at.tzinfo else log.created_at.replace(tzinfo=timezone.utc)
            ver_times.append(max(0.0, (t2 - t1).total_seconds() / 60.0))
    avg_ver_minutes = round(sum(ver_times) / len(ver_times), 1) if ver_times else None

    return {
        "total_reports": total,
        "verified_reports": verified,
        "pending_reports": pending,
        "rejected_reports": rejected,
        "conflicting_reports": conflicting,
        "active_incidents": sum(1 for i in incidents if i.verification_status in ("reported", "under_review", "verified")),
        "average_verification_minutes": avg_ver_minutes,
        "by_category": by_category,
        "by_district": by_district,
        "by_severity": by_severity,
        "road_accessibility_distribution": road_dist,
        "total_users": db.query(User).count(),
    }


@router.post("/incidents/{incident_id}/verify")
async def verify_incident(
    incident_id: int,
    payload: AdminVerifyRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    inc = db.get(Incident, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")

    prev_status = inc.verification_status
    status_map = {
        "verify": "verified",
        "reject": "rejected",
        "under_review": "under_review",
        "resolve": "resolved",
        "mark_duplicate": "duplicate",
    }
    new_status = status_map[payload.action]
    inc.verification_status = new_status
    if payload.action == "mark_duplicate" and payload.parent_incident_id:
        inc.parent_incident_id = payload.parent_incident_id
    if payload.action == "verify":
        inc.is_conflicting = False

    db.add(
        VerificationLog(
            incident_id=inc.id,
            admin_id=admin.id,
            action=payload.action,
            previous_status=prev_status,
            new_status=new_status,
            remarks=payload.remarks,
        )
    )
    db.add(
        AuditLog(
            actor_id=admin.id,
            action=f"incident_{payload.action}",
            target_type="incident",
            target_id=str(inc.id),
            details=payload.remarks,
        )
    )

    # Adjust reporter reliability
    reporter = db.get(User, inc.created_by)
    if reporter:
        if payload.action == "verify":
            reporter.reliability_score = min(1.0, round(reporter.reliability_score + 0.03, 2))
        elif payload.action == "reject":
            reporter.reliability_score = max(0.1, round(reporter.reliability_score - 0.08, 2))

    # Update linked road status
    if inc.road_id:
        if payload.override_road_status:
            rs = db.query(RoadStatus).filter(RoadStatus.road_id == inc.road_id).first()
            if rs:
                rs.status = payload.override_road_status
                rs.source_type = "verified_authority"
                rs.last_verified_at = datetime.now(timezone.utc)
                rs.reason = payload.remarks or inc.title
        else:
            refresh_road_status_from_incidents(db, inc.road_id)

    # Notify reporter
    db.add(
        Notification(
            user_id=inc.created_by,
            title=f"Incident {new_status.replace('_', ' ').title()}",
            message=f"Your report '{inc.title}' is now {new_status}. {payload.remarks or ''}".strip(),
            notification_type="verification_update",
            incident_id=inc.id,
            road_id=inc.road_id,
            dedupe_key=f"ver-{inc.id}-{new_status}",
        )
    )

    db.commit()
    await ws_manager.broadcast(
        "incident_verified",
        {"incident_id": inc.id, "road_id": inc.road_id, "verification_status": new_status},
    )
    return {"incident_id": inc.id, "previous_status": prev_status, "new_status": new_status}


@router.get("/users")
def list_users(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [UserOut.model_validate(u) for u in users]


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(
    user_id: int,
    payload: AdminUserUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if payload.role is not None:
        user.role = payload.role
    if payload.verification_status is not None:
        user.verification_status = payload.verification_status
    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.reliability_score is not None:
        user.reliability_score = payload.reliability_score

    db.add(
        AuditLog(
            actor_id=admin.id,
            action="user_updated",
            target_type="user",
            target_id=str(user.id),
            details=f"role={user.role}, active={user.is_active}",
        )
    )
    db.commit()
    db.refresh(user)
    return user


@router.get("/settings")
def get_system_settings(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(SystemSetting).order_by(SystemSetting.key.asc()).all()
    return [
        {"key": r.key, "value": r.value, "description": r.description, "updated_at": r.updated_at.isoformat()}
        for r in rows
    ]


@router.put("/settings/{key}")
def update_system_setting(
    key: str,
    payload: SystemSettingUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.get(SystemSetting, key)
    if not row:
        raise HTTPException(status_code=404, detail="Setting not found")
    row.value = payload.value
    db.add(
        AuditLog(
            actor_id=admin.id,
            action="setting_updated",
            target_type="system_setting",
            target_id=key,
            details=f"new_value={payload.value}",
        )
    )
    db.commit()
    return {"key": row.key, "value": row.value}


@router.get("/audit-logs")
def list_audit_logs(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(100).all()
    return [
        {
            "id": l.id,
            "actor_id": l.actor_id,
            "action": l.action,
            "target_type": l.target_type,
            "target_id": l.target_id,
            "details": l.details,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]
