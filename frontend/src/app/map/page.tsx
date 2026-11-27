"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Compass, Filter, Search, X } from "lucide-react";
import { apiFetch, getCachedSnapshot, WS_URL } from "@/lib/api";
import type { Incident, Road } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), { ssr: false });

const INCIDENT_CATEGORIES = [
  "Flooded Road",
  "Waterlogging",
  "Road Blockage",
  "Landslide",
  "Road Damage",
  "Bridge Damage",
  "Heavy Rainfall Impact",
];

export default function LiveMapPage() {
  const [roads, setRoads] = useState<Road[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilters, setStatusFilters] = useState<string[]>([]);
  const [categoryFilters, setCategoryFilters] = useState<string[]>([]);
  const [selectedRoad, setSelectedRoad] = useState<Road | null>(null);
  const [center, setCenter] = useState<[number, number]>([26.1445, 92.4]);
  const [zoom, setZoom] = useState(7);
  const [cachedAt, setCachedAt] = useState<string | null>(null);

  const loadMapData = useCallback(async () => {
    const roadParams = new URLSearchParams();
    if (statusFilters.length) roadParams.set("status", statusFilters.join(","));
    if (searchQuery.trim()) roadParams.set("q", searchQuery.trim());

    const incParams = new URLSearchParams();
    if (categoryFilters.length) incParams.set("category", categoryFilters.join(","));

    try {
      const [rData, iData] = await Promise.all([
        apiFetch<Road[]>(`/api/roads?${roadParams.toString()}`, {}, "live_map_roads"),
        apiFetch<Incident[]>(`/api/incidents?${incParams.toString()}`, {}, "live_map_incidents"),
      ]);
      setRoads(rData);
      setIncidents(iData);
      setCachedAt(null);
    } catch {
      const snap = getCachedSnapshot<Road[]>("live_map_roads");
      if (snap) setCachedAt(snap.cachedAt);
    }
  }, [statusFilters, categoryFilters, searchQuery]);

  useEffect(() => {
    loadMapData();
  }, [loadMapData]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${WS_URL}/ws/updates`);
      ws.onmessage = () => {
        loadMapData();
      };
    } catch {
      // ignore if offline
    }
    return () => ws?.close();
  }, [loadMapData]);

  const toggleStatus = (s: string) => {
    setStatusFilters((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  };

  const toggleCategory = (c: string) => {
    setCategoryFilters((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setCenter([pos.coords.latitude, pos.coords.longitude]);
      setZoom(11);
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Live Road Accessibility Map</h1>
          <p className="text-xs text-slate-600">
            Click any road corridor or incident marker for confidence score, water level, and AI explanation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search road, district, state..."
              className="rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-sm w-60 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <button
            onClick={handleLocateMe}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Compass className="h-4 w-4 text-emerald-600" /> My GPS
          </button>
          <Link
            href="/report"
            className="rounded-lg bg-red-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-red-500"
          >
            + Report Issue
          </Link>
        </div>
      </div>

      {cachedAt && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-2 text-xs text-amber-800">
          Showing cached map snapshot from {new Date(cachedAt).toLocaleString()} (not live data).
        </div>
      )}

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-700 mr-1">
            <Filter className="h-3.5 w-3.5" /> Road Status:
          </span>
          {["ACCESSIBLE", "CAUTION", "BLOCKED", "UNKNOWN"].map((st) => (
            <button
              key={st}
              onClick={() => toggleStatus(st)}
              className={`rounded-full px-3 py-1 font-medium border transition ${
                statusFilters.includes(st)
                  ? "bg-[#0c1b33] text-white border-[#0c1b33]"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-700 mr-1">Incident Type:</span>
          {INCIDENT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => toggleCategory(cat)}
              className={`rounded-full px-2.5 py-1 border transition ${
                categoryFilters.includes(cat)
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-4">
        <div className={selectedRoad ? "lg:col-span-8" : "lg:col-span-12"}>
          <LeafletMap
            roads={roads}
            incidents={incidents}
            center={center}
            zoom={zoom}
            heightClass="h-[560px]"
            onSelectRoad={(r) => setSelectedRoad(r)}
          />
        </div>

        {selectedRoad && (
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 h-fit">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{selectedRoad.road_name}</h2>
                <p className="text-xs text-slate-500">
                  {selectedRoad.district}, {selectedRoad.state} &bull; {selectedRoad.length_km} km
                </p>
              </div>
              <button onClick={() => setSelectedRoad(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <StatusBadge status={selectedRoad.status_info?.status} />
              <span className="text-xs font-semibold text-slate-700">
                Confidence: {Math.round(selectedRoad.status_info?.confidence_score || 0)}/100
              </span>
            </div>

            {selectedRoad.is_demo_baseline && (
              <div className="rounded bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600">
                Baseline demonstration corridor geometry
              </div>
            )}

            <div className="text-xs text-slate-700 space-y-1.5 border-t border-slate-100 pt-3">
              <div><strong>Supporting Reports:</strong> {selectedRoad.status_info?.evidence_count ?? 0}</div>
              <div><strong>Source:</strong> {selectedRoad.status_info?.source_type || "system"}</div>
              <div>
                <strong>Last Updated:</strong>{" "}
                {selectedRoad.status_info?.updated_at
                  ? new Date(selectedRoad.status_info.updated_at).toLocaleString()
                  : "N/A"}
              </div>
              {selectedRoad.near_water_body && (
                <div><strong>Nearby Water Body:</strong> {selectedRoad.water_body_name || "Yes"}</div>
              )}
            </div>

            {selectedRoad.status_info?.ai_explanation && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                <div className="font-semibold text-slate-900 mb-1">Intelligence Summary</div>
                {selectedRoad.status_info.ai_explanation}
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <Link
                href={`/roads/${selectedRoad.id}`}
                className="flex-1 text-center rounded-lg bg-[#0c1b33] py-2 text-xs font-semibold text-white hover:bg-[#13294b]"
              >
                Full Road Details
              </Link>
              <Link
                href={`/report?road_id=${selectedRoad.id}&lat=${selectedRoad.center_lat}&lng=${selectedRoad.center_lng}`}
                className="flex-1 text-center rounded-lg border border-slate-300 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Report Update
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
