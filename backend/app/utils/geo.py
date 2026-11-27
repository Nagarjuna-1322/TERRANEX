import json
import math
from typing import Iterable, Tuple


EARTH_RADIUS_KM = 6371.0


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate great-circle distance in kilometers between two WGS84 coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return EARTH_RADIUS_KM * c


def bounding_box(lat: float, lng: float, radius_km: float) -> Tuple[float, float, float, float]:
    """Return (min_lat, max_lat, min_lng, max_lng) for fast spatial pre-filtering."""
    lat_delta = radius_km / 111.0
    cos_lat = max(math.cos(math.radians(lat)), 0.01)
    lng_delta = radius_km / (111.320 * cos_lat)
    return (lat - lat_delta, lat + lat_delta, lng - lng_delta, lng + lng_delta)


def linestring_center(coords: Iterable[list[float]]) -> Tuple[float, float]:
    """Return (lat, lng) midpoint from GeoJSON [lng, lat] coordinates."""
    pts = list(coords)
    if not pts:
        return (26.1445, 91.7362)
    mid = pts[len(pts) // 2]
    return (float(mid[1]), float(mid[0]))


def parse_geojson(geometry_str: str) -> dict:
    return json.loads(geometry_str)
