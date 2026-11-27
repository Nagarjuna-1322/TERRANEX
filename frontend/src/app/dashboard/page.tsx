"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Bell, MapPin, Navigation, PlusCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import type { Incident, Road, RoadStats } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const [stats, setStats] = useState<RoadStats | null>(null);
  const [roads, setRoads] = useState<Road[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);

  useEffect(() => {
    apiFetch<RoadStats>("/api/roads/stats", {}, "dash_stats").then(setStats).catch(() => {});
    apiFetch<Road[]>("/api/roads", {}, "dash_roads").then(setRoads).catch(() => {});
    apiFetch<Incident[]>("/api/incidents?limit=10", {}, "dash_inc").then(setIncidents).catch(() => {});
  }, []);

  if (loading) return <div className="mx-auto max-w-6xl px-4 py-12 text-slate-500">Loading dashboard...</div>;
  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to view your Dashboard</h1>
        <Link href="/login" className="inline-block rounded-lg bg-[#0c1b33] px-5 py-2.5 text-sm font-semibold text-white">
          Sign In
        </Link>
      </div>
    );
  }

  const blockedRoads = roads.filter((r) => r.status_info?.status === "BLOCKED");
  const accessibleRoads = roads.filter((r) => r.status_info?.status === "ACCESSIBLE");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Welcome, {user.name}</h1>
          <p className="text-sm text-slate-600">
            Monitoring Region: {user.district || "Kamrup Metropolitan"}, {user.state || "Assam"} &bull; Role:{" "}
            <span className="font-semibold capitalize">{user.role.replace("_", " ")}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/report" className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500">
            <PlusCircle className="h-4 w-4" /> Report Road Issue
          </Link>
          <Link href="/map" className="inline-flex items-center gap-1.5 rounded-lg bg-[#0c1b33] px-4 py-2 text-sm font-semibold text-white hover:bg-[#13294b]">
            <MapPin className="h-4 w-4" /> Open Live Map
          </Link>
          <Link href="/routes" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <Navigation className="h-4 w-4" /> Safe Routes
          </Link>
        </div>
      </div>

      {/* Real Database Statistics */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: "Total Roads", val: stats.total_roads, color: "text-slate-900" },
            { label: "Accessible", val: stats.accessible_roads, color: "text-emerald-600" },
            { label: "Caution", val: stats.caution_roads, color: "text-amber-600" },
            { label: "Blocked", val: stats.blocked_roads, color: "text-red-600" },
            { label: "Unknown", val: stats.unknown_roads, color: "text-slate-500" },
            { label: "Active Incidents", val: stats.active_incidents, color: "text-sky-700" },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className={`text-2xl font-bold ${c.color}`}>{c.val}</div>
              <div className="text-xs text-slate-500 mt-0.5">{c.label}</div>
            </div>
          ))}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" /> Recent Flood &amp; Road Reports
            </h2>
            <Link href="/disruptions" className="text-xs text-emerald-700 font-medium hover:underline">
              View all
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {incidents.slice(0, 6).map((inc) => (
              <Link key={inc.id} href={`/incidents/${inc.id}`} className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50 px-2 rounded">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{inc.title}</div>
                  <div className="text-xs text-slate-500">
                    {inc.incident_type} &bull; {inc.district || "NE Region"} &bull; {inc.verification_status}
                  </div>
                </div>
                <StatusBadge status={inc.reported_accessibility} />
              </Link>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-red-200 bg-red-50/50 p-5 space-y-2">
            <h2 className="font-bold text-red-900 text-sm">Blocked Roads ({blockedRoads.length})</h2>
            {blockedRoads.length === 0 ? (
              <p className="text-xs text-slate-600">No blocked roads currently reported.</p>
            ) : (
              blockedRoads.map((r) => (
                <Link key={r.id} href={`/roads/${r.id}`} className="block rounded-lg bg-white border border-red-200 p-3 text-xs hover:border-red-300">
                  <div className="font-semibold text-slate-900">{r.road_name}</div>
                  <div className="text-slate-600 mt-0.5">{r.status_info?.reason}</div>
                </Link>
              ))
            )}
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-2">
            <h2 className="font-bold text-emerald-900 text-sm">Accessible Corridors ({accessibleRoads.length})</h2>
            {accessibleRoads.slice(0, 4).map((r) => (
              <Link key={r.id} href={`/roads/${r.id}`} className="block rounded-lg bg-white border border-emerald-200 p-3 text-xs hover:border-emerald-300">
                <div className="font-semibold text-slate-900">{r.road_name}</div>
                <div className="text-slate-600 mt-0.5">{r.district}, {r.state}</div>
              </Link>
            ))}
          </div>

          <Link href="/notifications" className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-sm font-medium text-slate-800 hover:bg-slate-50">
            <span className="flex items-center gap-2"><Bell className="h-4 w-4 text-sky-600" /> View All Notifications</span>
            <span className="text-xs text-slate-500">&rarr;</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
