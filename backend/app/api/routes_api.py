from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.admin import RouteRequest
from app.services.routing import evaluate_routes
from app.services.weather import fetch_weather_for_coords

router = APIRouter(prefix="/api", tags=["Routing & Weather"])


@router.post("/routes/evaluate")
def evaluate_route_accessibility(payload: RouteRequest, db: Session = Depends(get_db)):
    return evaluate_routes(
        db=db,
        start_lat=payload.start_lat,
        start_lng=payload.start_lng,
        end_lat=payload.end_lat,
        end_lng=payload.end_lng,
        start_name=payload.start_name or "Origin",
        end_name=payload.end_name or "Destination",
        avoid_caution=payload.avoid_caution,
    )


@router.get("/weather")
async def get_weather(
    lat: float = Query(26.1445, ge=-90.0, le=90.0),
    lng: float = Query(91.7362, ge=-180.0, le=180.0),
):
    return await fetch_weather_for_coords(lat, lng)
