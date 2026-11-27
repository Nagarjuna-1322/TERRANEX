"use client";

import React, { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Compass, UploadCloud } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import { enqueueOfflineReport } from "@/lib/offlineQueue";
import type { Incident, Road } from "@/lib/types";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), { ssr: false });

const CATEGORIES = [
  "Flooded Road",
  "Waterlogging",
  "Road Blockage",
  "Landslide",
  "Road Damage",
  "Bridge Damage",
  "Heavy Rainfall Impact",
  "Other Road Hazards",
];

function ReportIncidentForm() {
  const { user, isOnline } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [roads, setRoads] = useState<Road[]>([]);
  const [incidentType, setIncidentType] = useState("Flooded Road");
  const [roadId, setRoadId] = useState(searchParams.get("road_id") || "");
  const [roadNameInput, setRoadNameInput] = useState("");
  const [lat, setLat] = useState(Number(searchParams.get("lat")) || 26.1445);
  const [lng, setLng] = useState(Number(searchParams.get("lng")) || 91.7362);
  const [accessibility, setAccessibility] = useState<"ACCESSIBLE" | "CAUTION" | "BLOCKED" | "UNKNOWN">("CAUTION");
  const [passability, setPassability] = useState("light_vehicles_only");
  const [waterLevel, setWaterLevel] = useState("");
  const [obstructions, setObstructions] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<Road[]>("/api/roads", {}, "report_roads_list").then(setRoads).catch(() => {});
  }, []);

  const detectGps = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by this browser. Click on the map to set coordinates.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
      },
      () => setError("GPS permission denied or unavailable. Click the map to select location manually.")
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);

    const clientReportId = `tn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = {
      incident_type: incidentType,
      description,
      latitude: lat,
      longitude: lng,
      road_id: roadId ? Number(roadId) : undefined,
      road_name_input: roadNameInput || undefined,
      reported_accessibility: accessibility,
      vehicle_passability: passability,
      water_level_cm: waterLevel ? Number(waterLevel) : undefined,
      obstructions: obstructions || undefined,
      observed_at: new Date().toISOString(),
      client_report_id: clientReportId,
    };

    try {
      if (!isOnline) {
        await enqueueOfflineReport({ ...payload, queued_at: new Date().toISOString() });
        setMessage("You are offline. Report saved locally and will automatically sync when connectivity returns.");
        setSubmitting(false);
        return;
      }

      const created = await apiFetch<Incident>("/api/incidents", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        await apiFetch(`/api/incidents/${created.id}/evidence`, {
          method: "POST",
          body: fd,
        });
      }

      router.push(`/incidents/${created.id}`);
    } catch (err: unknown) {
      if (!navigator.onLine) {
        await enqueueOfflineReport({ ...payload, queued_at: new Date().toISOString() });
        setMessage("Network interrupted. Report queued locally for automatic sync.");
      } else {
        setError(err instanceof Error ? err.message : "Failed to submit report");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to Report a Road Issue</h1>
        <p className="text-sm text-slate-600">
          Accountable reporting helps prevent spam and enables our AI confidence &amp; verification workflow.
        </p>
        <Link href="/login" className="inline-block rounded-lg bg-[#0c1b33] px-5 py-2.5 text-sm font-semibold text-white">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Report Road Accessibility / Flood Incident</h1>
        <p className="text-sm text-slate-600">
          Use GPS auto-detection or click anywhere on the map to pin the exact road location.
        </p>
      </div>

      {error && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>}
      {message && <div className="rounded-lg bg-sky-50 border border-sky-200 p-3 text-sm text-sky-800">{message}</div>}

      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Incident Category</label>
              <select
                value={incidentType}
                onChange={(e) => setIncidentType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Road Accessibility</label>
              <select
                value={accessibility}
                onChange={(e) => setAccessibility(e.target.value as "ACCESSIBLE" | "CAUTION" | "BLOCKED" | "UNKNOWN")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="BLOCKED">BLOCKED (Impassable)</option>
                <option value="CAUTION">CAUTION (Partial / Risky)</option>
                <option value="ACCESSIBLE">ACCESSIBLE (Clear / Passable)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Monitored Road Corridor (Optional)</label>
            <select
              value={roadId}
              onChange={(e) => setRoadId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Auto-match nearest road by GPS</option>
              {roads.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.road_name} ({r.district})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Road / Landmark Name</label>
            <input
              type="text"
              value={roadNameInput}
              onChange={(e) => setRoadNameInput(e.target.value)}
              placeholder="e.g., GS Road near Rukminigaon Flyover"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Vehicle Passability</label>
              <select
                value={passability}
                onChange={(e) => setPassability(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="impassable">Impassable</option>
                <option value="heavy_vehicles_only">Heavy Vehicles Only</option>
                <option value="light_vehicles_only">Light Vehicles / SUVs</option>
                <option value="two_wheelers_only">Two-Wheelers Only</option>
                <option value="all_vehicles_slow">All Vehicles (Slow)</option>
                <option value="normal">Normal Flow</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Water Level (cm, optional)</label>
              <input
                type="number"
                min={0}
                max={2000}
                value={waterLevel}
                onChange={(e) => setWaterLevel(e.target.value)}
                placeholder="e.g., 45"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Obstructions (optional)</label>
            <input
              type="text"
              value={obstructions}
              onChange={(e) => setObstructions(e.target.value)}
              placeholder="e.g., Fallen tree, landslide debris, submerged culvert"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Detailed Observation</label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe water depth, current speed, or road damage..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Supporting Photo / Video (optional)</label>
            <label className="mt-1 flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2.5 text-xs text-slate-600 cursor-pointer hover:bg-slate-50">
              <UploadCloud className="h-4 w-4 text-emerald-600" />
              <span>{file ? file.name : "Upload JPG, PNG, WEBP, or MP4 (max 10 MB)"}</span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.mp4"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#0c1b33] py-2.5 text-sm font-semibold text-white hover:bg-[#13294b] disabled:opacity-60"
          >
            {submitting ? "Submitting Report..." : isOnline ? "Submit Road Report" : "Save Report Offline"}
          </button>
        </form>

        <div className="lg:col-span-6 space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs text-slate-700">
                <strong>Selected Coordinates:</strong> {lat.toFixed(5)}, {lng.toFixed(5)}
              </div>
              <button
                type="button"
                onClick={detectGps}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <Compass className="h-3.5 w-3.5" /> Use Current GPS
              </button>
            </div>
            <LeafletMap
              roads={roads}
              center={[lat, lng]}
              zoom={9}
              heightClass="h-[460px]"
              selectedPin={[lat, lng]}
              onMapClick={(newLat, newLng) => {
                setLat(newLat);
                setLng(newLng);
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ReportIncidentPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-8 text-slate-500">Loading report form...</div>}>
      <ReportIncidentForm />
    </Suspense>
  );
}
