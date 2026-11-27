# TerraNex — AI-Powered Flood Intelligence & Road Accessibility Platform

**Know the Road. Avoid the Risk. Reach Safely.**

TerraNex is a production-oriented road accessibility and public safety intelligence platform designed for flood-prone regions, with an initial focus on India's North Eastern Region.

## Key Capabilities
- **4-State Road Classification**: `ACCESSIBLE` (green), `CAUTION` (amber/yellow), `BLOCKED` (red), `UNKNOWN` (grey) with configurable freshness decay.
- **Interactive GIS Map**: Leaflet + OpenStreetMap with colored road polylines, incident markers, GPS discovery, search, and dynamic filters.
- **AI Intelligence Engine**: Incident text classification (scikit-learn + rule-based), spatial/temporal duplicate detection, conflicting report detection, and explainable 0–100 confidence scoring.
- **Route Accessibility**: Graph-based route evaluation that excludes verified blocked roads, highlights caution zones, and explains recommendations.
- **Offline-First PWA**: Service worker caching + IndexedDB offline report queue with automatic synchronization when connectivity returns.
- **Authority & Admin Console**: Incident verification, duplicate merging, conflict investigation, geographic analytics, user management, and configurable system thresholds.

## Quick Start (Local Development)

### 1. Backend (FastAPI)
```bash
cd backend
uv venv
.venv\Scripts\activate   # Windows (or source .venv/bin/activate on Linux/macOS)
uv pip install -r requirements.txt
cp ../.env.example .env
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js)
```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000 in your browser.

### 3. Docker Compose (Production with PostGIS & Redis)
```bash
cp .env.example .env
docker compose up --build
```

## Documentation
- [Architecture & Data Flow](docs/ARCHITECTURE.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- API Docs (when running): `http://localhost:8000/docs`
