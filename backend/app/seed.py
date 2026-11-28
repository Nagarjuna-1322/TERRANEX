import json
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from app.core.database import Base, SessionLocal, engine
from app.models import (
    Road,
    RoadStatus,
    SystemSetting,
)
from app.utils.geo import linestring_center


DEFAULT_SETTINGS = [
    ("freshness_accessible_hours", "12", "Hours before an ACCESSIBLE status decays to UNKNOWN without new verification"),
    ("freshness_caution_hours", "18", "Hours before a CAUTION status decays to UNKNOWN without new verification"),
    ("freshness_blocked_hours", "24", "Hours before a BLOCKED status decays to UNKNOWN without new verification"),
    ("duplicate_radius_km", "0.5", "Spatial radius in km for clustering duplicate incident reports"),
    ("duplicate_window_hours", "6", "Time window in hours for clustering duplicate incident reports"),
    ("conflict_window_hours", "4", "Time window in hours to flag contradictory road accessibility reports"),
    ("auto_verify_min_reports", "3", "Minimum independent corroborating reports before elevating confidence"),
]


# North East India baseline road corridors (demonstration baseline geometry for GIS)
NE_INDIA_ROADS = [
    {
        "road_name": "GS Road (Guwahati-Shillong Corridor, NH-6)",
        "highway_code": "NH-6",
        "district": "Kamrup Metropolitan",
        "state": "Assam",
        "coords": [[91.7458, 26.1445], [91.7850, 26.1120], [91.8250, 26.0700], [91.8600, 26.0100]],
        "length_km": 18.4,
        "elevation_m": 62.0,
        "near_water_body": True,
        "water_body_name": "Bharalu / Basistha Basin",
        "status": "CAUTION",
        "confidence": 78.0,
        "reason": "Waterlogging reported near Rukminigaon & Khanapara stretch (baseline demo)",
    },
    {
        "road_name": "AT Road (Assam Trunk Road, NH-27)",
        "highway_code": "NH-27",
        "district": "Kamrup Metropolitan",
        "state": "Assam",
        "coords": [[91.7010, 26.1705], [91.7350, 26.1780], [91.7680, 26.1850]],
        "length_km": 8.2,
        "elevation_m": 54.0,
        "near_water_body": True,
        "water_body_name": "Brahmaputra River",
        "status": "ACCESSIBLE",
        "confidence": 85.0,
        "reason": "Clear traffic flow verified by baseline monitoring (demo)",
    },
    {
        "road_name": "Kaziranga - Bokakhat Floodplain Highway (NH-715)",
        "highway_code": "NH-715",
        "district": "Golaghat",
        "state": "Assam",
        "coords": [[93.3600, 26.5800], [93.4500, 26.6150], [93.5600, 26.6350]],
        "length_km": 22.5,
        "elevation_m": 71.0,
        "near_water_body": True,
        "water_body_name": "Brahmaputra Floodplain / Difalu River",
        "status": "BLOCKED",
        "confidence": 89.0,
        "reason": "Severe riverine overflow across low-lying embankment (baseline demo)",
    },
    {
        "road_name": "Jorhat - Nimati Ghat Link Road",
        "highway_code": "MDR-14",
        "district": "Jorhat",
        "state": "Assam",
        "coords": [[94.2167, 26.7509], [94.2350, 26.8050], [94.2520, 26.8580]],
        "length_km": 13.8,
        "elevation_m": 82.0,
        "near_water_body": True,
        "water_body_name": "Brahmaputra River",
        "status": "BLOCKED",
        "confidence": 84.0,
        "reason": "Approach road submerged near ferry ghat (baseline demo)",
    },
    {
        "road_name": "Silchar - Haflong Hill Highway (NH-27)",
        "highway_code": "NH-27",
        "district": "Cachar",
        "state": "Assam",
        "coords": [[92.7789, 24.8333], [92.8600, 24.9400], [92.9500, 25.0500]],
        "length_km": 31.0,
        "elevation_m": 210.0,
        "near_water_body": True,
        "water_body_name": "Barak River",
        "status": "CAUTION",
        "confidence": 72.0,
        "reason": "Minor landslide debris cleared to single-lane passage (baseline demo)",
    },
    {
        "road_name": "Shillong - Cherrapunji (Sohra) Road (SH-5)",
        "highway_code": "SH-5",
        "district": "East Khasi Hills",
        "state": "Meghalaya",
        "coords": [[91.8933, 25.5788], [91.8100, 25.4300], [91.7320, 25.2702]],
        "length_km": 46.2,
        "elevation_m": 1480.0,
        "near_water_body": False,
        "water_body_name": None,
        "status": "CAUTION",
        "confidence": 76.0,
        "reason": "Heavy rainfall & low visibility along Mawdok valley ridge (baseline demo)",
    },
    {
        "road_name": "Umiam - Nongpoh Bypass (NH-6)",
        "highway_code": "NH-6",
        "district": "Ri-Bhoi",
        "state": "Meghalaya",
        "coords": [[91.8800, 25.9000], [91.8850, 25.7900], [91.8900, 25.6700]],
        "length_km": 27.4,
        "elevation_m": 920.0,
        "near_water_body": True,
        "water_body_name": "Umiam Lake",
        "status": "ACCESSIBLE",
        "confidence": 88.0,
        "reason": "All lanes open and drained (baseline demo)",
    },
    {
        "road_name": "Itanagar - Banderdewa Highway (NH-415)",
        "highway_code": "NH-415",
        "district": "Papum Pare",
        "state": "Arunachal Pradesh",
        "coords": [[93.6053, 27.0844], [93.7200, 27.0950], [93.8300, 27.1050]],
        "length_km": 24.0,
        "elevation_m": 340.0,
        "near_water_body": True,
        "water_body_name": "Dikrong River",
        "status": "UNKNOWN",
        "confidence": 20.0,
        "reason": "No recent verified reports within freshness window",
    },
    {
        "road_name": "Imphal - Mao Gate Highway (NH-2)",
        "highway_code": "NH-2",
        "district": "Imphal West",
        "state": "Manipur",
        "coords": [[93.9368, 24.8170], [93.9600, 25.0200], [94.0800, 25.2500]],
        "length_km": 52.0,
        "elevation_m": 790.0,
        "near_water_body": True,
        "water_body_name": "Imphal River",
        "status": "ACCESSIBLE",
        "confidence": 80.0,
        "reason": "Normal connectivity reported (baseline demo)",
    },
    {
        "road_name": "Dimapur - Kohima Four-Lane Highway (NH-29)",
        "highway_code": "NH-29",
        "district": "Kohima",
        "state": "Nagaland",
        "coords": [[93.7266, 25.9091], [93.9100, 25.7900], [94.1086, 25.6751]],
        "length_km": 58.3,
        "elevation_m": 850.0,
        "near_water_body": False,
        "water_body_name": None,
        "status": "CAUTION",
        "confidence": 74.0,
        "reason": "Rockfall watch near Dzudza bridge section (baseline demo)",
    },
    {
        "road_name": "Agartala - Udaipur Highway (NH-8)",
        "highway_code": "NH-8",
        "district": "West Tripura",
        "state": "Tripura",
        "coords": [[91.2868, 23.8315], [91.3800, 23.6900], [91.4850, 23.5340]],
        "length_km": 41.0,
        "elevation_m": 28.0,
        "near_water_body": True,
        "water_body_name": "Gomati River",
        "status": "ACCESSIBLE",
        "confidence": 84.0,
        "reason": "Highway clear above flood level (baseline demo)",
    },
    {
        "road_name": "Gangtok - Rangpo Teesta Corridor (NH-10)",
        "highway_code": "NH-10",
        "district": "Gangtok",
        "state": "Sikkim",
        "coords": [[88.5320, 27.1750], [88.5800, 27.2500], [88.6138, 27.3314]],
        "length_km": 36.5,
        "elevation_m": 1150.0,
        "near_water_body": True,
        "water_body_name": "Teesta River",
        "status": "CAUTION",
        "confidence": 79.0,
        "reason": "Active riverbank erosion monitoring near Singtam (baseline demo)",
    },
]


def seed_database(db: Session) -> None:
    now = datetime.now(timezone.utc)

    # 1. System settings
    for key, value, desc in DEFAULT_SETTINGS:
        if not db.get(SystemSetting, key):
            db.add(SystemSetting(key=key, value=value, description=desc))

    # 2. Baseline North East India roads
    if db.query(Road).count() == 0:
        seeded_roads: list[Road] = []
        for item in NE_INDIA_ROADS:
            geom = {"type": "LineString", "coordinates": item["coords"]}
            c_lat, c_lng = linestring_center(item["coords"])
            road = Road(
                road_name=item["road_name"],
                highway_code=item["highway_code"],
                district=item["district"],
                state=item["state"],
                geometry=json.dumps(geom),
                center_lat=c_lat,
                center_lng=c_lng,
                length_km=item["length_km"],
                elevation_m=item["elevation_m"],
                near_water_body=item["near_water_body"],
                water_body_name=item["water_body_name"],
                is_demo_baseline=True,
            )
            db.add(road)
            db.flush()

            status_rec = RoadStatus(
                road_id=road.id,
                status=item["status"],
                confidence_score=item["confidence"],
                evidence_count=2 if item["status"] != "UNKNOWN" else 0,
                source_type="baseline_demonstration",
                reason=item["reason"],
                ai_explanation=(
                    f"Road condition marked as {item['status']} (confidence {item['confidence']:.0f}/100). "
                    f"Source: {item['reason']}."
                ),
                last_verified_at=now - timedelta(hours=1) if item["status"] != "UNKNOWN" else None,
            )
            db.add(status_rec)
            seeded_roads.append(road)

    db.commit()


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        seed_database(session)
    print("TerraNex database seeded successfully.")
