"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import type { Incident, Road } from "@/lib/types";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), { ssr: false });

interface AnalyticsData {
  by_category: Record<string, number>;
  by_district: Record<string, number>;
  by_severity: Record<string, number>;
  road_accessibility_distribution: Record<string, number>;
}

export default function AdminAnalyticsPage() {
  const { user } = useAuth();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [roads, setRoads] = useState<Road[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [districtFilter, setDistrictFilter] = useState("");

  useEffect(() => {
    if (user?.role !== "admin") return;
    const qs = districtFilter ? `?district=${encodeURIComponent(districtFilter)}` : "";
    apiFetch<AnalyticsData>(`/api/admin/analytics${qs}`).then(setData).catch(() => {});
    apiFetch<Road[]>("/api/roads").then(setRoads).catch(() => {});
    apiFetch<Incident[]>(`/api/incidents${qs}`).then(setIncidents).catch(() => {});
  }, [user, districtFilter]);

  if (!user || user.role !== "admin") {
    return <div className="mx-auto max-w-xl px-4 py-16 text-center text-red-700 font-semibold">Administrator access required.</div>;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Geographic &amp; Flood Analytics</h1>
        <input
          type="text"
          value={districtFilter}
          onChange={(e) => setDistrictFilter(e.target.value)}
          placeholder="Filter by district..."
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        />
      </div>

      <LeafletMap roads={roads} incidents={incidents} heightClass="h-[380px]" zoom={6} center={[26.15, 92.4]} />

      {data && (
        <div className="grid md:grid-cols-3 gap-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-sm text-slate-900 mb-3">District Incident Distribution</h2>
            <div className="space-y-2 text-xs">
              {Object.entries(data.by_district).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-slate-100 pb-1">
                  <span>{k}</span><strong>{v}</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-sm text-slate-900 mb-3">Incident Categories</h2>
            <div className="space-y-2 text-xs">
              {Object.entries(data.by_category).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-slate-100 pb-1">
                  <span>{k}</span><strong>{v}</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-sm text-slate-900 mb-3">Road Status Distribution</h2>
            <div className="space-y-2 text-xs">
              {Object.entries(data.road_accessibility_distribution).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-slate-100 pb-1">
                  <span>{k}</span><strong>{v}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
