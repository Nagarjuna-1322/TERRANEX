import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from app.api import admin, auth, incidents, notifications, roads, routes_api
from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.seed import seed_database
from app.services.ws_manager import ws_manager

settings = get_settings()
limiter = Limiter(key_func=get_remote_address)


@asynccontextmanager
async def lifespan(app: FastAPI):
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)
    yield


app = FastAPI(
    title="TerraNex API",
    description="AI-Powered Flood Intelligence & Road Accessibility Monitoring Platform",
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

app.include_router(auth.router)
app.include_router(roads.router)
app.include_router(incidents.router)
app.include_router(routes_api.router)
app.include_router(notifications.router)
app.include_router(admin.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "database_backend": "postgresql" if "postgresql" in settings.DATABASE_URL else "sqlite",
        "supabase_url": settings.SUPABASE_URL,
        "supabase_storage_enabled": bool(
            settings.SUPABASE_URL and (settings.SUPABASE_SECRET_KEY or settings.SUPABASE_SERVICE_ROLE_KEY)
        ),
    }


@app.websocket("/ws/updates")
async def websocket_updates(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
