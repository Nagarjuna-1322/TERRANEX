import io
import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from pydantic import ValidationError

os.environ["DATABASE_URL"] = "sqlite:///./test_terranex.db"
os.environ["ENVIRONMENT"] = "test"

from app.core.config import Settings  # noqa: E402
from app.core.database import Base, get_db  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.models import User  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import seed_database  # noqa: E402

SQLALCHEMY_TEST_URL = "sqlite:///./test_terranex.db"
TEST_USER_EMAIL = "test-traveler@example.com"
TEST_USER_PASSWORD = "test-user-password"
TEST_ADMIN_EMAIL = "test-admin@example.com"
TEST_ADMIN_PASSWORD = "test-admin-password"
engine = create_engine(SQLALCHEMY_TEST_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(scope="module", autouse=True)
def setup_test_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestingSessionLocal() as db:
        seed_database(db)
        db.add_all(
            [
                User(
                    name="Test Traveler",
                    email=TEST_USER_EMAIL,
                    password_hash=hash_password(TEST_USER_PASSWORD),
                    role="public_user",
                    verification_status="verified",
                    email_verified=True,
                    reliability_score=0.9,
                    district="Kamrup",
                    state="Assam",
                ),
                User(
                    name="Test Administrator",
                    email=TEST_ADMIN_EMAIL,
                    password_hash=hash_password(TEST_ADMIN_PASSWORD),
                    role="admin",
                    verification_status="verified",
                    email_verified=True,
                    reliability_score=1.0,
                    district="Kamrup",
                    state="Assam",
                ),
            ]
        )
        db.commit()
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    if os.path.exists("./test_terranex.db"):
        os.remove("./test_terranex.db")


client = TestClient(app)


def _login(email: str, password: str) -> str:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return resp.json()["access_token"]


def test_production_requires_a_configured_secret_key():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, ENVIRONMENT="production", SECRET_KEY="")

    generated = Settings(_env_file=None, ENVIRONMENT="test", SECRET_KEY="")
    assert len(generated.SECRET_KEY) >= 32


def test_health_and_public_roads():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "healthy"

    roads = client.get("/api/roads")
    assert roads.status_code == 200
    data = roads.json()
    assert len(data) >= 10
    assert all(rd["status_info"]["status"] in {"ACCESSIBLE", "CAUTION", "BLOCKED", "UNKNOWN"} for rd in data)


def test_road_stats_and_filters():
    stats = client.get("/api/roads/stats").json()
    assert stats["total_roads"] >= 10
    blocked = client.get("/api/roads?status=BLOCKED").json()
    assert all(rd["status_info"]["status"] == "BLOCKED" for rd in blocked)


def test_register_login_and_rbac():
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Test Traveler",
            "email": "traveler@example.com",
            "password": "Password@123",
            "district": "Kamrup",
            "state": "Assam",
        },
    )
    assert reg.status_code == 201
    user_token = reg.json()["access_token"]

    # Public user cannot access admin analytics
    forbidden = client.get("/api/admin/analytics", headers={"Authorization": f"Bearer {user_token}"})
    assert forbidden.status_code == 403

    # Unauthenticated user cannot submit incident
    unauth = client.post(
        "/api/incidents",
        json={
            "incident_type": "Flooded Road",
            "description": "Deep flood water on road",
            "latitude": 26.178,
            "longitude": 91.735,
            "reported_accessibility": "BLOCKED",
        },
    )
    assert unauth.status_code == 401


def test_incident_ai_duplicate_conflict_and_verification_flow():
    user_token = _login(TEST_USER_EMAIL, TEST_USER_PASSWORD)
    admin_token = _login(TEST_ADMIN_EMAIL, TEST_ADMIN_PASSWORD)

    # Submit a flooded road report near AT Road (id 2, lat 26.178, lng 91.735)
    inc_resp = client.post(
        "/api/incidents",
        headers={"Authorization": f"Bearer {user_token}"},
        json={
            "incident_type": "Flooded Road",
            "description": "Road completely submerged under deep flood water, vehicles impassable",
            "latitude": 26.178,
            "longitude": 91.735,
            "road_id": 2,
            "reported_accessibility": "BLOCKED",
            "vehicle_passability": "impassable",
            "water_level_cm": 85.0,
            "client_report_id": "offline-uuid-1001",
        },
    )
    assert inc_resp.status_code == 201
    inc_data = inc_resp.json()
    inc_id = inc_data["id"]
    assert inc_data["severity"] == "critical"
    assert inc_data["ai_confidence"] > 0

    # Duplicate report within radius & window clusters into same incident
    dup_resp = client.post(
        "/api/incidents",
        headers={"Authorization": f"Bearer {user_token}"},
        json={
            "incident_type": "Flooded Road",
            "description": "Another observation confirming deep floodwater on AT Road",
            "latitude": 26.1782,
            "longitude": 91.7352,
            "road_id": 2,
            "reported_accessibility": "BLOCKED",
            "client_report_id": "offline-uuid-1002",
        },
    )
    assert dup_resp.status_code == 201
    assert dup_resp.json()["id"] == inc_id

    # Invalid file upload rejected
    bad_file = client.post(
        f"/api/incidents/{inc_id}/evidence",
        headers={"Authorization": f"Bearer {user_token}"},
        files={"file": ("malware.exe", io.BytesIO(b"MZ..."), "application/octet-stream")},
    )
    assert bad_file.status_code == 400

    # Valid PNG upload accepted
    good_file = client.post(
        f"/api/incidents/{inc_id}/evidence",
        headers={"Authorization": f"Bearer {user_token}"},
        files={"file": ("flood.png", io.BytesIO(b"\x89PNG\r\n\x1a\nfakeimg"), "image/png")},
    )
    assert good_file.status_code == 200

    # Admin verifies the incident
    ver_resp = client.post(
        f"/api/admin/incidents/{inc_id}/verify",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"action": "verify", "remarks": "Confirmed by district emergency control room"},
    )
    assert ver_resp.status_code == 200
    assert ver_resp.json()["new_status"] == "verified"

    # Road status reflects BLOCKED
    road_detail = client.get("/api/roads/2").json()
    assert road_detail["road"]["status_info"]["status"] == "BLOCKED"


def test_route_accessibility_evaluation():
    resp = client.post(
        "/api/routes/evaluate",
        json={
            "start_lat": 26.1445,
            "start_lng": 91.7362,
            "end_lat": 25.5788,
            "end_lng": 91.8933,
            "start_name": "Guwahati",
            "end_name": "Shillong",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "routes" in data
    assert "message" in data
