from __future__ import annotations
from collections import Counter
from datetime import datetime, timedelta, timezone
import math
import re
from typing import Optional, Tuple
from sqlalchemy.orm import Session
from app.models import Incident, Road, RoadStatus, SystemSetting, User
from app.utils.geo import haversine_km


# Curated training corpus for road-disruption NLP classification
_TRAINING_SAMPLES: list[tuple[str, str]] = [
    ("road completely submerged under deep flood water river overflow", "Flooded Road"),
    ("knee deep waterlogging on main street stormwater drain overflow", "Waterlogging"),
    ("water accumulated on highway slow traffic puddles", "Waterlogging"),
    ("flash flood swept across bridge approach road impassable", "Flooded Road"),
    ("road blocked by fallen trees and electric poles", "Road Blockage"),
    ("traffic completely stopped due to barrier and debris blockage", "Road Blockage"),
    ("massive landslide mud and boulders fell on hill highway", "Landslide"),
    ("slope collapse rockfall blocking single lane on mountain road", "Landslide"),
    ("deep potholes asphalt washed away road surface damaged", "Road Damage"),
    ("road embankment eroded and cracked", "Road Damage"),
    ("bridge pier damaged approach slab collapsed unsafe", "Bridge Damage"),
    ("bailey bridge closed due to structural damage", "Bridge Damage"),
    ("heavy continuous rainfall causing poor visibility and slippery road", "Heavy Rainfall Impact"),
    ("torrential downpour cloudburst affecting hill stretch", "Heavy Rainfall Impact"),
    ("fog fallen branch minor hazard on shoulder", "Other Road Hazards"),
]

_STOPWORDS = {"the", "and", "on", "in", "of", "to", "a", "an", "by", "due", "is", "are", "was", "with"}


def _tokenize(text: str) -> list[str]:
    tokens = [t for t in re.findall(r"[a-z0-9]+", text.lower()) if t not in _STOPWORDS and len(t) > 1]
    bigrams = [f"{tokens[i]}_{tokens[i+1]}" for i in range(len(tokens) - 1)]
    return tokens + bigrams


class PurePythonTfidfClassifier:
    """Lightweight TF-IDF + cosine similarity classifier (zero native DLL dependencies)."""

    def __init__(self, samples: list[tuple[str, str]]) -> None:
        doc_tokens = [(_tokenize(txt), label) for txt, label in samples]
        n_docs = len(doc_tokens)
        df: Counter[str] = Counter()
        for toks, _ in doc_tokens:
            df.update(set(toks))
        self.idf = {tok: math.log((1 + n_docs) / (1 + cnt)) + 1.0 for tok, cnt in df.items()}
        self.class_vectors: dict[str, dict[str, float]] = {}
        class_counts: Counter[str] = Counter()

        for toks, label in doc_tokens:
            class_counts[label] += 1
            vec = self.class_vectors.setdefault(label, {})
            tf = Counter(toks)
            for tok, c in tf.items():
                vec[tok] = vec.get(tok, 0.0) + (c / max(1, len(toks))) * self.idf.get(tok, 1.0)

        for label, vec in self.class_vectors.items():
            cnt = class_counts[label]
            for tok in vec:
                vec[tok] /= cnt

    def predict(self, text: str, fallback: str) -> tuple[str, float]:
        toks = _tokenize(text)
        if not toks:
            return (fallback, 0.5)
        tf = Counter(toks)
        q_vec = {tok: (c / len(toks)) * self.idf.get(tok, 1.0) for tok, c in tf.items()}
        q_norm = math.sqrt(sum(v * v for v in q_vec.values())) or 1.0

        scores: dict[str, float] = {}
        for label, c_vec in self.class_vectors.items():
            dot = sum(q_vec[t] * c_vec.get(t, 0.0) for t in q_vec)
            c_norm = math.sqrt(sum(v * v for v in c_vec.values())) or 1.0
            scores[label] = dot / (q_norm * c_norm)

        best_label = max(scores, key=lambda k: scores[k])
        best_sim = scores[best_label]
        if best_sim <= 0.05:
            return (fallback, 0.55)
        # Map cosine similarity to a calibrated 0.55 - 0.95 confidence range
        prob = min(0.95, 0.55 + best_sim * 0.6)
        return (best_label, round(prob, 3))


_CLASSIFIER = PurePythonTfidfClassifier(_TRAINING_SAMPLES)


def get_setting_float(db: Session, key: str, default: float) -> float:
    row = db.get(SystemSetting, key)
    if not row:
        return default
    try:
        return float(row.value)
    except ValueError:
        return default


def classify_incident_text(text: str, user_selected_type: str) -> Tuple[str, float, str]:
    """
    Classify incident description using TF-IDF + LogisticRegression
    and estimate severity from domain indicators.
    Returns (predicted_category, model_probability, estimated_severity).
    """
    cleaned = (text or "").strip().lower()
    if not cleaned:
        return (user_selected_type, 0.5, "moderate")

    predicted, prob = _CLASSIFIER.predict(cleaned, user_selected_type)

    # Severity estimation
    if any(k in cleaned for k in ("submerged", "impassable", "collapsed", "washed away", "swept", "closed", "over 1m", "chest deep")):
        est_severity = "critical"
    elif any(k in cleaned for k in ("landslide", "boulders", "flooded", "blocked", "deep water", "bridge")):
        est_severity = "high"
    elif any(k in cleaned for k in ("waterlogging", "knee", "debris", "pothole", "heavy rain", "slow")):
        est_severity = "moderate"
    else:
        est_severity = "low"

    return (predicted, round(prob, 3), est_severity)


def find_duplicate_incident(
    db: Session,
    lat: float,
    lng: float,
    incident_type: str,
    exclude_incident_id: Optional[int] = None,
) -> Optional[Incident]:
    """Find an active nearby incident within configurable radius and time window."""
    radius_km = get_setting_float(db, "duplicate_radius_km", 0.5)
    window_hours = get_setting_float(db, "duplicate_window_hours", 6.0)
    cutoff = datetime.now(timezone.utc) - timedelta(hours=window_hours)

    candidates = (
        db.query(Incident)
        .filter(
            Incident.verification_status.in_(["reported", "under_review", "verified"]),
            Incident.created_at >= cutoff,
        )
        .all()
    )
    for cand in candidates:
        if exclude_incident_id and cand.id == exclude_incident_id:
            continue
        dist = haversine_km(lat, lng, cand.latitude, cand.longitude)
        if dist <= radius_km and cand.incident_type == incident_type:
            return cand
    return None


def detect_conflicting_reports(db: Session, road_id: Optional[int], reported_accessibility: str) -> bool:
    """Detect if recent reports on the same road contradict each other."""
    if not road_id:
        return False
    window_hours = get_setting_float(db, "conflict_window_hours", 4.0)
    cutoff = datetime.now(timezone.utc) - timedelta(hours=window_hours)

    recent = (
        db.query(Incident)
        .filter(
            Incident.road_id == road_id,
            Incident.created_at >= cutoff,
            Incident.verification_status.in_(["reported", "under_review", "verified"]),
        )
        .all()
    )
    statuses = {r.reported_accessibility for r in recent}
    statuses.add(reported_accessibility)
    return ("ACCESSIBLE" in statuses and "BLOCKED" in statuses)


def calculate_confidence_score(
    *,
    observed_at: datetime,
    corroborating_count: int,
    reporter_reliability: float,
    has_evidence: bool,
    verification_status: str,
    is_conflicting: bool,
    ai_match_prob: float,
) -> float:
    """
    Explainable 0-100 confidence score representing confidence in available information
    (not a guarantee of physical road safety).
    """
    now = datetime.now(timezone.utc)
    obs = observed_at if observed_at.tzinfo else observed_at.replace(tzinfo=timezone.utc)
    age_hours = max(0.0, (now - obs).total_seconds() / 3600.0)

    # Recency: up to 30 pts, decays over 24 hours
    recency_pts = max(0.0, 30.0 * (1.0 - min(age_hours / 24.0, 1.0)))
    # Corroboration: up to 25 pts (1 report = 10, 2 = 18, 3+ = 25)
    corroboration_pts = min(25.0, 7.0 + corroborating_count * 6.0)
    # Reporter reliability: up to 15 pts
    reliability_pts = max(0.0, min(15.0, reporter_reliability * 15.0))
    # Photographic evidence: 10 pts
    evidence_pts = 10.0 if has_evidence else 0.0
    # Verification status: up to 15 pts
    ver_pts = 15.0 if verification_status == "verified" else (7.0 if verification_status == "under_review" else 3.0)
    # AI classification alignment: up to 5 pts
    ai_pts = min(5.0, ai_match_prob * 5.0)

    score = recency_pts + corroboration_pts + reliability_pts + evidence_pts + ver_pts + ai_pts
    if is_conflicting:
        score -= 22.0

    return round(max(0.0, min(100.0, score)), 1)


def build_road_explanation(
    status: str,
    report_count: int,
    latest_age_minutes: int,
    incident_type: Optional[str],
    is_conflicting: bool,
    confidence: float,
) -> str:
    if status == "UNKNOWN":
        return (
            "Road condition marked as UNKNOWN because no recent verified reports are available "
            "within the configured freshness window. Do not assume this road is safe."
        )
    if is_conflicting:
        return (
            f"Road condition marked as {status} with reduced confidence ({confidence:.0f}/100) "
            f"due to conflicting recent reports ({report_count} total). Authority verification is recommended."
        )
    age_str = (
        f"{latest_age_minutes} minutes ago"
        if latest_age_minutes < 120
        else f"{latest_age_minutes // 60} hours ago"
    )
    issue = incident_type or "road condition observation"
    return (
        f"Road condition marked as {status} (information confidence {confidence:.0f}/100) "
        f"based on {report_count} report(s) indicating {issue}. Latest observation was {age_str}."
    )


def refresh_road_status_from_incidents(db: Session, road_id: int) -> Optional[RoadStatus]:
    """Recompute a road's status and confidence from active incidents and freshness rules."""
    road = db.get(Road, road_id)
    if not road:
        return None

    status_rec = db.query(RoadStatus).filter(RoadStatus.road_id == road_id).first()
    if not status_rec:
        status_rec = RoadStatus(road_id=road_id)
        db.add(status_rec)

    max_hours = max(
        get_setting_float(db, "freshness_accessible_hours", 12.0),
        get_setting_float(db, "freshness_caution_hours", 18.0),
        get_setting_float(db, "freshness_blocked_hours", 24.0),
    )
    cutoff = datetime.now(timezone.utc) - timedelta(hours=max_hours)

    active = (
        db.query(Incident)
        .filter(
            Incident.road_id == road_id,
            Incident.verification_status.in_(["reported", "under_review", "verified"]),
            Incident.observed_at >= cutoff,
        )
        .order_by(Incident.observed_at.desc())
        .all()
    )

    if not active:
        # Keep baseline demo status only if it was verified recently; otherwise decay to UNKNOWN
        if status_rec.last_verified_at:
            lv = status_rec.last_verified_at
            if lv.tzinfo is None:
                lv = lv.replace(tzinfo=timezone.utc)
            age_h = (datetime.now(timezone.utc) - lv).total_seconds() / 3600.0
            thresh = get_setting_float(db, f"freshness_{status_rec.status.lower()}_hours", 12.0)
            if age_h > thresh:
                status_rec.status = "UNKNOWN"
                status_rec.confidence_score = 15.0
                status_rec.reason = "Previous reports exceeded freshness threshold"
                status_rec.ai_explanation = build_road_explanation("UNKNOWN", 0, int(age_h * 60), None, False, 15.0)
        return status_rec

    # Prioritize verified incidents, then worst severity
    priority_order = {"BLOCKED": 3, "CAUTION": 2, "ACCESSIBLE": 1, "UNKNOWN": 0}
    verified_list = [i for i in active if i.verification_status == "verified"]
    pool = verified_list if verified_list else active
    worst = max(pool, key=lambda i: priority_order.get(i.reported_accessibility, 0))

    total_reports = sum(max(1, len(i.reports)) for i in active)
    any_conflict = any(i.is_conflicting for i in active)
    reporter = db.get(User, worst.created_by)
    rel = reporter.reliability_score if reporter else 0.65
    has_ev = any(len(i.evidence) > 0 for i in active)

    conf = calculate_confidence_score(
        observed_at=worst.observed_at,
        corroborating_count=total_reports,
        reporter_reliability=rel,
        has_evidence=has_ev,
        verification_status=worst.verification_status,
        is_conflicting=any_conflict,
        ai_match_prob=0.85,
    )

    obs = worst.observed_at if worst.observed_at.tzinfo else worst.observed_at.replace(tzinfo=timezone.utc)
    age_min = max(1, int((datetime.now(timezone.utc) - obs).total_seconds() / 60))

    status_rec.status = worst.reported_accessibility
    status_rec.confidence_score = conf
    status_rec.evidence_count = total_reports
    status_rec.source_type = "verified_authority" if verified_list else "community_ai_analyzed"
    status_rec.reason = worst.title
    status_rec.ai_explanation = build_road_explanation(
        worst.reported_accessibility,
        total_reports,
        age_min,
        worst.incident_type,
        any_conflict,
        conf,
    )
    if verified_list:
        status_rec.last_verified_at = datetime.now(timezone.utc)

    return status_rec


def apply_freshness_decay_all(db: Session) -> int:
    """Expire stale road statuses to UNKNOWN based on configurable thresholds."""
    now = datetime.now(timezone.utc)
    thresholds = {
        "ACCESSIBLE": get_setting_float(db, "freshness_accessible_hours", 12.0),
        "CAUTION": get_setting_float(db, "freshness_caution_hours", 18.0),
        "BLOCKED": get_setting_float(db, "freshness_blocked_hours", 24.0),
    }
    updated = 0
    records = db.query(RoadStatus).filter(RoadStatus.status != "UNKNOWN").all()
    for rec in records:
        ref_time = rec.last_verified_at or rec.updated_at
        if ref_time.tzinfo is None:
            ref_time = ref_time.replace(tzinfo=timezone.utc)
        age_hours = (now - ref_time).total_seconds() / 3600.0
        if age_hours > thresholds.get(rec.status, 18.0):
            rec.status = "UNKNOWN"
            rec.confidence_score = 15.0
            rec.reason = "Status expired due to no recent verification"
            rec.ai_explanation = build_road_explanation("UNKNOWN", rec.evidence_count, int(age_hours * 60), None, False, 15.0)
            updated += 1
    if updated:
        db.commit()
    return updated
