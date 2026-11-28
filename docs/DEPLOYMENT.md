# TerraNex Deployment & Supabase Guide

## 1. Using the Configured TERRANEX Supabase Backend (PostgreSQL + PostGIS)
TerraNex's PostgreSQL + PostGIS schema (`terranex_initial_postgis_schema`) and baseline North East India corridors are deployed on the **TERRANEX** Supabase project (`ukrwdekdjqpxzgqkqeep`, `https://ukrwdekdjqpxzgqkqeep.supabase.co`).

To connect the FastAPI backend directly to your **TERRANEX** Supabase Postgres database:
1. Copy `.env.example` to `backend/.env`.
2. Set `DATABASE_URL`:
   ```env
   DATABASE_URL=postgresql+psycopg://postgres:<YOUR_SUPABASE_DB_PASSWORD>@db.ukrwdekdjqpxzgqkqeep.supabase.co:5432/postgres?sslmode=require
   ```
3. Run `python -m app.seed` (or start `uvicorn app.main:app` which auto-seeds missing baseline records).

## 2. Local Development (Zero-Setup SQLite Fallback)
If `DATABASE_URL=sqlite:///./terranex.db` is used, TerraNex runs locally with full geospatial Haversine & GeoJSON support.

## 3. Docker Compose (Self-Hosted PostGIS + Redis)
```bash
cp .env.example .env
docker compose up --build -d
```

## 4. Vercel Deployment (Frontend)
1. Import `https://github.com/Nagarjuna-1322/TERRANEX.git` into Vercel.
2. Set **Root Directory** to `frontend` (recommended) — or leave at `/` (handled by root `vercel.json`).
3. Configure Environment Variables in Vercel Project Settings:
   - `NEXT_PUBLIC_API_URL`: Your deployed FastAPI backend URL (e.g., `https://api.terranex.yourdomain.com`)
   - `NEXT_PUBLIC_WS_URL`: Your deployed WebSocket URL (e.g., `wss://api.terranex.yourdomain.com`)
   - `NEXT_PUBLIC_SUPABASE_URL`: `https://ukrwdekdjqpxzgqkqeep.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Your TERRANEX Supabase anon key (see `frontend/.env.example`)
4. Deploy!

