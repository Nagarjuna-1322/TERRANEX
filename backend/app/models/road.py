from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Road(Base):
    __tablename__ = "roads"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    road_name: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    highway_code: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    district: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    state: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    # GeoJSON LineString geometry stored as JSON text (compatible with both SQLite and PostGIS migration)
    geometry: Mapped[str] = mapped_column(Text, nullable=False)
    center_lat: Mapped[float] = mapped_column(Float, index=True, nullable=False)
    center_lng: Mapped[float] = mapped_column(Float, index=True, nullable=False)
    length_km: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    elevation_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    near_water_body: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    water_body_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    is_demo_baseline: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    status_record: Mapped["RoadStatus | None"] = relationship(
        back_populates="road", uselist=False, cascade="all, delete-orphan"
    )
    incidents: Mapped[list["Incident"]] = relationship(back_populates="road")


class RoadStatus(Base):
    __tablename__ = "road_status"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    road_id: Mapped[int] = mapped_column(ForeignKey("roads.id", ondelete="CASCADE"), unique=True, nullable=False)
    # ACCESSIBLE | CAUTION | BLOCKED | UNKNOWN
    status: Mapped[str] = mapped_column(String(24), default="UNKNOWN", index=True, nullable=False)
    confidence_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    evidence_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    source_type: Mapped[str] = mapped_column(String(64), default="system", nullable=False)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    road: Mapped["Road"] = relationship(back_populates="status_record")
