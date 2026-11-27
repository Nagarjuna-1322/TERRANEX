"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowLeft, Sparkles } from "lucide-react";
import { API_URL, apiFetch } from "@/lib/api";
import type { Incident } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), { ssr: false });

export default function IncidentDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const [inc, setInc] = useState<Incident | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    apiFetch<Incident>(`/api/incidents/${id}`)
      .then(setInc)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load incident"));
  }, [id]);

  if (error) return <div className="mx-auto max-w-4xl px-4 py-10 text-red-600">{error}</div>;
  if (!inc) return <div className="mx-auto max-w-4xl px-4 py-10 text-slate-500">Loading incident details...</div>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <Link href="/disruptions" className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> All Disruptions
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{inc.incident_type}</span>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">{inc.title}</h1>
            <p className="text-xs text-slate-500 mt-1">
              {inc.district || "North East Region"}, {inc.state || "India"} &bull; Observed{" "}
              {new Date(inc.observed_at).toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={inc.reported_accessibility} />
            <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-semibold text-slate-700 uppercase">
              {inc.verification_status}
            </span>
          </div>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">{inc.description}</p>

        <div className="grid sm:grid-cols-3 gap-3 text-xs bg-slate-50 rounded-xl p-4 border border-slate-200">
          <div><strong>Severity:</strong> <span className="uppercase">{inc.severity}</span></div>
          <div><strong>Passability:</strong> {inc.vehicle_passability.replace(/_/g, " ")}</div>
          <div><strong>Water Level:</strong> {inc.water_level_cm ? `${inc.water_level_cm} cm` : "Not measured"}</div>
          <div><strong>AI Category:</strong> {inc.ai_classification || inc.incident_type}</div>
          <div><strong>Info Confidence:</strong> {Math.round(inc.ai_confidence)}/100</div>
          <div><strong>Conflict Flag:</strong> {inc.is_conflicting ? "Yes (Under Review)" : "No"}</div>
        </div>

        {inc.ai_explanation && (
          <div className="rounded-xl bg-sky-50 border border-sky-200 p-4 text-xs text-sky-900 flex gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-sky-700 mt-0.5" />
            <div>
              <strong>AI Intelligence Analysis: </strong>
              {inc.ai_explanation}
            </div>
          </div>
        )}

        <LeafletMap incidents={[inc]} center={[inc.latitude, inc.longitude]} zoom={12} heightClass="h-[280px]" />

        {inc.evidence && inc.evidence.length > 0 && (
          <div className="space-y-2 pt-2">
            <h2 className="text-sm font-bold text-slate-900">Uploaded Evidence</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {inc.evidence.map((ev) => (
                <div key={ev.id} className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
                  {ev.file_type.startsWith("image/") ? (
                    <img src={`${API_URL}${ev.file_url}`} alt={ev.original_filename} className="w-full h-48 object-cover" />
                  ) : (
                    <a href={`${API_URL}${ev.file_url}`} target="_blank" rel="noreferrer" className="block p-4 text-xs text-sky-700 underline">
                      View {ev.original_filename}
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {inc.verification_logs && inc.verification_logs.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">Verification History</h2>
            <div className="space-y-1.5 text-xs text-slate-600">
              {inc.verification_logs.map((log) => (
                <div key={log.id} className="rounded bg-slate-50 px-3 py-2">
                  <strong>{log.action.toUpperCase()}</strong> ({log.previous_status} &rarr; {log.new_status})
                  {log.remarks ? ` — ${log.remarks}` : ""} &bull; {new Date(log.created_at).toLocaleString()}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
