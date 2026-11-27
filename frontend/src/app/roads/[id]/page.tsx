"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import { CloudRain, ArrowLeft } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { Road } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), { ssr: false });

interface RoadDetailPayload {
  road: Road;
  incidents: Array<{
    id: number;
    incident_type: string;
    title: string;
    severity: string;
    reported_accessibility: string;
    verification_status: string;
    water_level_cm?: number | null;
    obstructions?: string | null;
    observed_at: string;
    ai_confidence: number;
  }>;
  weather: {
    source: string;
    available: boolean;
    temperature_c?: number | null;
    rain_mm_hr?: number | null;
    rainfall_risk?: string;
    attribution?: string;
  };
}

export default function RoadDetailPage() {
  const params = useParams();
  const roadId = params?.id as string;
  const [detail, setDetail] = useState<RoadDetailPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!roadId) return;
    apiFetch<RoadDetailPayload>(`/api/roads/${roadId}`)
      .then(setDetail)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load road"));
  }, [roadId]);

  if (error) {
    return <div className="mx-auto max-w-4xl px-4 py-10 text-red-600">{error}</div>;
  }
  if (!detail) {
    return <div className="mx-auto max-w-4xl px-4 py-10 text-slate-500">Loading road intelligence...</div>;
  }

  const { road, incidents, weather } = detail;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <Link href="/map" className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Back to Live Map
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{road.road_name}</h1>
            <p className="text-sm text-slate-600">
              {road.highway_code ? `${road.highway_code} • ` : ""}
              {road.district}, {road.state} &bull; {road.length_km} km
              {road.elevation_m ? ` • Elev. ${road.elevation_m} m` : ""}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge status={road.status_info?.status} />
            <span className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              Info Confidence: {Math.round(road.status_info?.confidence_score || 0)}/100
            </span>
          </div>
        </div>

        {road.status_info?.ai_explanation && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700">
            <strong className="text-slate-900">AI &amp; Freshness Assessment: </strong>
            {road.status_info.ai_explanation}
          </div>
        )}

        <LeafletMap
          roads={[road]}
          center={[road.center_lat, road.center_lng]}
          zoom={10}
          heightClass="h-[320px]"
        />
      </div>

      {/* Weather Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <CloudRain className="h-6 w-6 text-sky-600 mt-0.5" />
          <div>
            <h2 className="font-semibold text-slate-900">Local Weather Observation ({weather.source})</h2>
            <p className="text-xs text-slate-500">{weather.attribution}</p>
          </div>
        </div>
        {weather.available ? (
          <div className="flex gap-5 text-sm">
            <div><span className="text-slate-500">Temp:</span> <strong>{weather.temperature_c ?? "-"} &deg;C</strong></div>
            <div><span className="text-slate-500">Rain:</span> <strong>{weather.rain_mm_hr ?? 0} mm/h</strong></div>
            <div><span className="text-slate-500">Risk:</span> <strong className="uppercase">{weather.rainfall_risk}</strong></div>
          </div>
        ) : (
          <span className="text-xs text-amber-700">Weather service temporarily unavailable</span>
        )}
      </div>

      {/* Linked Incidents */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Reported Incidents on this Corridor ({incidents.length})</h2>
          <Link
            href={`/report?road_id=${road.id}&lat=${road.center_lat}&lng=${road.center_lng}`}
            className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            Report Condition
          </Link>
        </div>
        {incidents.length === 0 ? (
          <p className="text-sm text-slate-500">No recent incidents logged for this road segment.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {incidents.map((inc) => (
              <div key={inc.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <Link href={`/incidents/${inc.id}`} className="font-semibold text-sm text-slate-900 hover:underline">
                    {inc.title}
                  </Link>
                  <div className="text-xs text-slate-500">
                    {inc.incident_type} &bull; Severity: {inc.severity} &bull; Verification: {inc.verification_status}
                    {inc.water_level_cm ? ` • Water: ${inc.water_level_cm} cm` : ""}
                  </div>
                </div>
                <StatusBadge status={inc.reported_accessibility} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
