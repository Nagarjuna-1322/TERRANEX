"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { Navigation } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { StatusBadge } from "@/components/StatusBadge";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), { ssr: false });

const PRESET_CITIES: Record<string, { lat: number; lng: number }> = {
  "Guwahati (Assam)": { lat: 26.1445, lng: 91.7362 },
  "Shillong (Meghalaya)": { lat: 25.5788, lng: 91.8933 },
  "Kaziranga / Bokakhat (Assam)": { lat: 26.615, lng: 93.45 },
  "Jorhat (Assam)": { lat: 26.7509, lng: 94.2167 },
  "Silchar (Assam)": { lat: 24.8333, lng: 92.7789 },
  "Dimapur (Nagaland)": { lat: 25.9091, lng: 93.7266 },
  "Kohima (Nagaland)": { lat: 25.6751, lng: 94.1086 },
  "Imphal (Manipur)": { lat: 24.817, lng: 93.9368 },
  "Agartala (Tripura)": { lat: 23.8315, lng: 91.2868 },
  "Gangtok (Sikkim)": { lat: 27.3314, lng: 88.6138 },
};

interface RouteOption {
  route_id: string;
  label: string;
  overall_status: string;
  distance_km: number;
  estimated_minutes: number;
  blocked_excluded_count: number;
  caution_count: number;
  unknown_count: number;
  explanation: string;
  polyline: [number, number][];
  segments: Array<{ road_id: number; road_name: string; status: string; confidence_score: number }>;
}

interface RouteResponse {
  has_reliable_route: boolean;
  message: string;
  routes: RouteOption[];
  blocked_roads_nearby: Array<{ road_id: number; road_name: string; reason?: string }>;
}

export default function RoutesPage() {
  const [originKey, setOriginKey] = useState("Guwahati (Assam)");
  const [destKey, setDestKey] = useState("Shillong (Meghalaya)");
  const [avoidCaution, setAvoidCaution] = useState(false);
  const [result, setResult] = useState<RouteResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const o = PRESET_CITIES[originKey];
    const d = PRESET_CITIES[destKey];
    try {
      const data = await apiFetch<RouteResponse>("/api/routes/evaluate", {
        method: "POST",
        body: JSON.stringify({
          start_lat: o.lat,
          start_lng: o.lng,
          end_lat: d.lat,
          end_lng: d.lng,
          start_name: originKey,
          end_name: destKey,
          avoid_caution: avoidCaution,
        }),
      });
      setResult(data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Route Accessibility &amp; Alternatives</h1>
        <p className="text-sm text-slate-600">
          Evaluate corridors between cities. Verified blocked roads are excluded; caution and unverified segments are flagged.
        </p>
      </div>

      <form onSubmit={handleEvaluate} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm grid md:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-700">Starting Location</label>
          <select value={originKey} onChange={(e) => setOriginKey(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            {Object.keys(PRESET_CITIES).map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Destination</label>
          <select value={destKey} onChange={(e) => setDestKey(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            {Object.keys(PRESET_CITIES).map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-700 pb-2">
          <input type="checkbox" checked={avoidCaution} onChange={(e) => setAvoidCaution(e.target.checked)} />
          Strictly avoid CAUTION segments
        </label>
        <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0c1b33] py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#13294b]">
          <Navigation className="h-4 w-4" /> {loading ? "Analyzing..." : "Evaluate Routes"}
        </button>
      </form>

      {result && (
        <div className="space-y-5">
          <div className={`rounded-xl border p-4 text-sm font-medium ${result.has_reliable_route ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-amber-50 border-amber-200 text-amber-900"}`}>
            {result.message}
          </div>

          <LeafletMap
            routePolylines={result.routes.map((r) => ({ polyline: r.polyline, status: r.overall_status, label: r.label }))}
            center={[PRESET_CITIES[originKey].lat, PRESET_CITIES[originKey].lng]}
            zoom={7}
            heightClass="h-[360px]"
          />

          <div className="grid md:grid-cols-2 gap-4">
            {result.routes.map((rt) => (
              <div key={rt.route_id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-slate-900">{rt.label}</h2>
                  <StatusBadge status={rt.overall_status} />
                </div>
                <div className="text-xs text-slate-600">
                  Est. Distance: <strong>{rt.distance_km} km</strong> &bull; Est. Time: <strong>{rt.estimated_minutes} min</strong> &bull; Blocked Excluded: <strong>{rt.blocked_excluded_count}</strong>
                </div>
                <p className="text-xs text-slate-700 bg-slate-50 rounded-lg p-3 border border-slate-200">{rt.explanation}</p>
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700">Monitored Segments Along Corridor:</div>
                  {rt.segments.map((s) => (
                    <div key={s.road_id} className="flex items-center justify-between text-xs border-b border-slate-100 pb-1">
                      <span>{s.road_name}</span>
                      <StatusBadge status={s.status} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
