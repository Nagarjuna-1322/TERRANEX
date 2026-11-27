"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, CheckSquare, Settings, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";

interface AdminAnalytics {
  total_reports: number;
  verified_reports: number;
  pending_reports: number;
  rejected_reports: number;
  conflicting_reports: number;
  active_incidents: number;
  average_verification_minutes: number | null;
  total_users: number;
  road_accessibility_distribution: Record<string, number>;
}

export default function AdminDashboardPage() {
  const { user, loading } = useAuth();
  const [data, setData] = useState<AdminAnalytics | null>(null);

  useEffect(() => {
    if (user?.role === "admin") {
      apiFetch<AdminAnalytics>("/api/admin/analytics").then(setData).catch(() => {});
    }
  }, [user]);

  if (loading) return <div className="mx-auto max-w-6xl px-4 py-12 text-slate-500">Loading...</div>;
  if (!user || user.role !== "admin") {
    return <div className="mx-auto max-w-xl px-4 py-16 text-center text-red-700 font-semibold">Administrator access required.</div>;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Authority &amp; Administrator Console</h1>
          <p className="text-sm text-slate-600">Centralized incident verification, GIS analytics, and system governance.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/verify" className="inline-flex items-center gap-1.5 rounded-lg bg-[#0c1b33] px-3.5 py-2 text-xs font-semibold text-white">
            <CheckSquare className="h-4 w-4" /> Verify Incidents
          </Link>
          <Link href="/admin/analytics" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700">
            <BarChart3 className="h-4 w-4" /> GIS Analytics
          </Link>
          <Link href="/admin/users" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700">
            <Users className="h-4 w-4" /> Users
          </Link>
          <Link href="/admin/settings" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700">
            <Settings className="h-4 w-4" /> Thresholds
          </Link>
        </div>
      </div>

      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Total Reports", val: data.total_reports },
            { label: "Pending Review", val: data.pending_reports },
            { label: "Verified Reports", val: data.verified_reports },
            { label: "Conflicting Reports", val: data.conflicting_reports },
            { label: "Active Incidents", val: data.active_incidents },
            { label: "Rejected Reports", val: data.rejected_reports },
            { label: "Avg Verification (min)", val: data.average_verification_minutes ?? "N/A" },
            { label: "Registered Users", val: data.total_users },
          ].map((m) => (
            <div key={m.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-2xl font-bold text-slate-900">{m.val}</div>
              <div className="text-xs text-slate-500 mt-1">{m.label}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
