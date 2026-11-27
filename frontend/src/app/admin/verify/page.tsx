"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import type { Incident } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

export default function AdminVerifyPage() {
  const { user } = useAuth();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [remarks, setRemarks] = useState<Record<number, string>>({});

  const load = () => {
    apiFetch<Incident[]>("/api/incidents?limit=100").then(setIncidents).catch(() => {});
  };

  useEffect(() => {
    if (user?.role === "admin") load();
  }, [user]);

  const handleAction = async (id: number, action: "verify" | "reject" | "under_review" | "resolve") => {
    await apiFetch(`/api/admin/incidents/${id}/verify`, {
      method: "POST",
      body: JSON.stringify({ action, remarks: remarks[id] || undefined }),
    });
    load();
  };

  if (!user || user.role !== "admin") {
    return <div className="mx-auto max-w-xl px-4 py-16 text-center text-red-700 font-semibold">Administrator access required.</div>;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Incident Verification &amp; Moderation</h1>

      <div className="space-y-4">
        {incidents.map((inc) => (
          <div key={inc.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <Link href={`/incidents/${inc.id}`} className="font-bold text-slate-900 hover:underline">
                  #{inc.id} {inc.title}
                </Link>
                <div className="text-xs text-slate-500">
                  {inc.incident_type} &bull; {inc.district || "NE Region"} &bull; Status: <strong>{inc.verification_status}</strong> &bull; AI Confidence: {Math.round(inc.ai_confidence)}/100
                  {inc.is_conflicting && <span className="ml-2 text-red-600 font-semibold">CONFLICT DETECTED</span>}
                </div>
              </div>
              <StatusBadge status={inc.reported_accessibility} />
            </div>

            <p className="text-xs text-slate-700">{inc.description}</p>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <input
                type="text"
                placeholder="Authority remarks..."
                value={remarks[inc.id] || ""}
                onChange={(e) => setRemarks((prev) => ({ ...prev, [inc.id]: e.target.value }))}
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button onClick={() => handleAction(inc.id, "verify")} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">
                Verify
              </button>
              <button onClick={() => handleAction(inc.id, "under_review")} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500">
                Under Review
              </button>
              <button onClick={() => handleAction(inc.id, "resolve")} className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500">
                Resolve
              </button>
              <button onClick={() => handleAction(inc.id, "reject")} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500">
                Reject
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
