from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Tuple
import httpx
from app.core.config import get_settings

settings = get_settings()

# In-memory TTL cache for weather responses: {(round_lat, round_lng): (expires_at, data)}
_WEATHER_CACHE: Dict[Tuple[float, float], Tuple[datetime, Dict[str, Any]]] = {}


async def fetch_weather_for_coords(lat: float, lng: float) -> Dict[str, Any]:
    """
    Fetch real-time rainfall & weather from Open-Meteo with TTL caching
    and graceful fallback when external API is unreachable.
    """
    key = (round(lat, 2), round(lng, 2))
    now = datetime.now(timezone.utc)

    cached = _WEATHER_CACHE.get(key)
    if cached and cached[0] > now:
        return {**cached[1], "cached": True}

    url = (
        f"{settings.OPEN_METEO_BASE_URL}/forecast"
        f"?latitude={lat}&longitude={lng}"
        "&current=temperature_2m,precipitation,rain,weather_code,wind_speed_10m"
        "&hourly=precipitation_probability,rain&forecast_days=1"
    )
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            raw = resp.json()

        current = raw.get("current", {})
        rain_mm = float(current.get("rain", 0.0) or 0.0)
        precip_mm = float(current.get("precipitation", 0.0) or 0.0)
        temp_c = current.get("temperature_2m")
        wind_kmh = current.get("wind_speed_10m")

        risk_level = "low"
        if rain_mm >= 15.0 or precip_mm >= 15.0:
            risk_level = "high"
        elif rain_mm >= 4.0 or precip_mm >= 4.0:
            risk_level = "moderate"

        data = {
            "source": "Open-Meteo API",
            "available": True,
            "cached": False,
            "observed_at": now.isoformat(),
            "temperature_c": temp_c,
            "rain_mm_hr": rain_mm,
            "precipitation_mm": precip_mm,
            "wind_speed_kmh": wind_kmh,
            "rainfall_risk": risk_level,
            "attribution": "Weather data via Open-Meteo (does not represent live road closures).",
        }
        _WEATHER_CACHE[key] = (
            now + timedelta(seconds=settings.WEATHER_CACHE_TTL_SECONDS),
            data,
        )
        return data
    except Exception as exc:
        return {
            "source": "Open-Meteo API (Unavailable)",
            "available": False,
            "cached": False,
            "observed_at": now.isoformat(),
            "temperature_c": None,
            "rain_mm_hr": None,
            "precipitation_mm": None,
            "wind_speed_kmh": None,
            "rainfall_risk": "unknown",
            "error": str(exc),
            "attribution": "External weather service unavailable; relying on local road & incident reports.",
        }
