# TerraNex Deployment & Supabase Guide

## 1. Using the Configured Supabase Backend (PostgreSQL + PostGIS)
TerraNex's PostgreSQL + PostGIS schema (`terranex_initial_postgis_schema`) is already applied on Supabase project `brvktkflzctwgtvbndxt` (`https://brvktkflzctwgtvbndxt.supabase.co`).

To connect the FastAPI backend directly to Supabase Postgres:
1. Copy `.env.example` to `backend/.env`.
2. Set `DATABASE_URL`:
   ```env
   DATABASE_URL=postgresql+psycopg://postgres:<YOUR_SUPABASE_DB_PASSWORD>@db.brvktkflzctwgtvbndxt.supabase.co:5432/postgres?sslmode=require
   ```
3. Run `python -m app.seed` (or start `uvicorn app.main:app` which auto-seeds missing baseline records).

## 2. Local Development (Zero-Setup SQLite Fallback)
If `DATABASE_URL=sqlite:///./terranex.db` is used, TerraNex runs locally with full geospatial Haversine & GeoJSON support.

## 3. Docker Compose (Self-Hosted PostGIS + Redis)
```bash
cp .env.example .env
docker compose up --build -d
```
