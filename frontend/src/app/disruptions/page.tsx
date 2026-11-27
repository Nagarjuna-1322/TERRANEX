"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Compass } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { Incident } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

export default function DisruptionsPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [gpsMode, setGpsMode] = useState(false);

  useEffect(() => {
    apiFetch<Incident[]>("/api/incidents?limit=50", {}, "disruptions_list").then(setIncidents).catch(() => {});
  }, []);

  const findNearby = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const data = await apiFetch<Incident[]>(
        `/api/incidents/nearby?lat=${pos.coords.latitude}&lng=${pos.coords.longitude}&radius_km=150`
      );
      setIncidents(data);
      setGpsMode(true);
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Road Disruptions &amp; Flood Reports</h1>
          <p className="text-sm text-slate-600">
            {gpsMode ? "Sorted by distance from your GPS location." : "Latest active and verified reports across the region."}
          </p>
        </div>
        <button
          onClick={findNearby}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <Compass className="h-4 w-4 text-emerald-600" /> Sort by My GPS
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {incidents.map((inc) => (
          <Link
            key={inc.id}
            href={`/incidents/${inc.id}`}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-slate-300 transition space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 uppercase">{inc.incident_type}</span>
              <StatusBadge status={inc.reported_accessibility} />
            </div>
            <h2 className="font-bold text-slate-900">{inc.title}</h2>
            <p className="text-xs text-slate-600 line-clamp-2">{inc.description}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px] text-slate-500">
              <span>
                {inc.district || "NE India"} &bull; {inc.verification_status} &bull; Confidence {Math.round(inc.ai_confidence)}/100
              </span>
              {inc.distance_km !== undefined && inc.distance_km !== null && (
                <span className="font-semibold text-emerald-700">{inc.distance_km} km away</span>
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
