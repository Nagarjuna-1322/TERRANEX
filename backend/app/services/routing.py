from __future__ import annotations
import json
from typing import Any, Dict, List
from sqlalchemy.orm import Session
from app.models import Road
from app.utils.geo import haversine_km


def evaluate_routes(
    db: Session,
    start_lat: float,
    start_lng: float,
    end_lat: float,
    end_lng: float,
    start_name: str = "Origin",
    end_name: str = "Destination",
    avoid_caution: bool = False,
) -> Dict[str, Any]:
    """
    Evaluate road accessibility between origin and destination using monitored road segments.
    Excludes verified BLOCKED roads from recommended routes, flags CAUTION and UNKNOWN roads,
    and clearly reports when no reliable route is available.
    """
    roads = db.query(Road).all()
    if not roads:
        return {
            "origin": {"name": start_name, "lat": start_lat, "lng": start_lng},
            "destination": {"name": end_name, "lat": end_lat, "lng": end_lng},
            "has_reliable_route": False,
            "message": "No monitored road network data available in this area.",
            "routes": [],
        }

    direct_km = haversine_km(start_lat, start_lng, end_lat, end_lng)
    mid_lat = (start_lat + end_lat) / 2.0
    mid_lng = (start_lng + end_lng) / 2.0
    corridor_radius = max(40.0, direct_km * 0.85)

    corridor_roads: List[tuple[float, Road]] = []
    for r in roads:
        d_start = haversine_km(start_lat, start_lng, r.center_lat, r.center_lng)
        d_end = haversine_km(end_lat, end_lng, r.center_lat, r.center_lng)
        d_mid = haversine_km(mid_lat, mid_lng, r.center_lat, r.center_lng)
        min_d = min(d_start, d_end, d_mid)
        if min_d <= corridor_radius:
            corridor_roads.append((min_d, r))

    corridor_roads.sort(key=lambda x: x[0])

    accessible_segs = []
    caution_segs = []
    blocked_segs = []
    unknown_segs = []

    for _, r in corridor_roads[:10]:
        st = r.status_record.status if r.status_record else "UNKNOWN"
        conf = r.status_record.confidence_score if r.status_record else 0.0
        seg_info = {
            "road_id": r.id,
            "road_name": r.road_name,
            "highway_code": r.highway_code,
            "district": r.district,
            "state": r.state,
            "status": st,
            "confidence_score": conf,
            "length_km": r.length_km,
            "reason": r.status_record.reason if r.status_record else None,
            "coordinates": json.loads(r.geometry).get("coordinates", []),
        }
        if st == "ACCESSIBLE":
            accessible_segs.append(seg_info)
        elif st == "CAUTION":
            caution_segs.append(seg_info)
        elif st == "BLOCKED":
            blocked_segs.append(seg_info)
        else:
            unknown_segs.append(seg_info)

    routes: List[Dict[str, Any]] = []

    # Option 1: Safest / Accessible-preferred corridor
    usable_primary = accessible_segs + ([] if avoid_caution else caution_segs[:1])
    if usable_primary:
        waypoints = [[start_lat, start_lng]]
        for seg in usable_primary[:3]:
            if seg["coordinates"]:
                pt = seg["coordinates"][len(seg["coordinates"]) // 2]
                waypoints.append([pt[1], pt[0]])
        waypoints.append([end_lat, end_lng])

        has_caution = any(s["status"] == "CAUTION" for s in usable_primary)
        est_dist = round(max(direct_km * 1.15, sum(s["length_km"] for s in usable_primary[:3])), 1)
        est_minutes = int(est_dist / (32.0 if has_caution else 45.0) * 60)

        routes.append({
            "route_id": "primary-accessible",
            "label": "Recommended Corridor" if not has_caution else "Primary Corridor (Caution Advised)",
            "overall_status": "CAUTION" if has_caution else "ACCESSIBLE",
            "distance_km": est_dist,
            "estimated_minutes": est_minutes,
            "blocked_excluded_count": len(blocked_segs),
            "caution_count": sum(1 for s in usable_primary if s["status"] == "CAUTION"),
            "unknown_count": 0,
            "segments": usable_primary[:4],
            "excluded_blocked_segments": blocked_segs,
            "polyline": waypoints,
            "explanation": (
                f"Excludes {len(blocked_segs)} blocked road(s). "
                + (
                    f"Includes {sum(1 for s in usable_primary if s['status'] == 'CAUTION')} caution section(s) — drive slowly and monitor water levels."
                    if has_caution
                    else "All included monitored segments are currently reported ACCESSIBLE."
                )
            ),
        })

    # Option 2: Alternative corridor including caution/unverified if primary is limited
    alt_pool = accessible_segs[1:] + caution_segs + unknown_segs
    if alt_pool and (not usable_primary or len(alt_pool) >= 1):
        waypoints_alt = [[start_lat, start_lng]]
        for seg in alt_pool[:3]:
            if seg["coordinates"]:
                pt = seg["coordinates"][0]
                waypoints_alt.append([pt[1], pt[0]])
        waypoints_alt.append([end_lat, end_lng])

        has_unknown = any(s["status"] == "UNKNOWN" for s in alt_pool[:3])
        est_dist = round(direct_km * 1.32, 1)
        est_minutes = int(est_dist / 30.0 * 60)

        routes.append({
            "route_id": "alternative-corridor",
            "label": "Alternative Route (Unverified / Caution Segments)" if has_unknown else "Alternative Route (Caution)",
            "overall_status": "UNKNOWN" if has_unknown else "CAUTION",
            "distance_km": est_dist,
            "estimated_minutes": est_minutes,
            "blocked_excluded_count": len(blocked_segs),
            "caution_count": sum(1 for s in alt_pool[:3] if s["status"] == "CAUTION"),
            "unknown_count": sum(1 for s in alt_pool[:3] if s["status"] == "UNKNOWN"),
            "segments": alt_pool[:3],
            "excluded_blocked_segments": blocked_segs,
            "polyline": waypoints_alt,
            "explanation": (
                "Alternative corridor avoiding verified blocked roads. "
                + (
                    "Contains UNKNOWN segments without recent verification — do not assume these are safe."
                    if has_unknown
                    else "Contains CAUTION segments with partial waterlogging or hazards."
                )
            ),
        })

    has_reliable = any(r["overall_status"] == "ACCESSIBLE" for r in routes)
    if not routes:
        msg = (
            "No reliable alternative route found: all monitored corridors near this path are blocked "
            "or lack connectivity data. Please delay travel or contact local authorities."
        )
    elif not has_reliable:
        msg = (
            "No fully verified ACCESSIBLE route was found. Available options include CAUTION or UNKNOWN segments."
        )
    else:
        msg = "Accessible corridor identified. Verified blocked segments have been excluded."

    return {
        "origin": {"name": start_name, "lat": start_lat, "lng": start_lng},
        "destination": {"name": end_name, "lat": end_lat, "lng": end_lng},
        "has_reliable_route": has_reliable,
        "message": msg,
        "blocked_roads_nearby": blocked_segs,
        "routes": routes,
    }
