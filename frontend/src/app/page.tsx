"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { AlertTriangle, ArrowRight, CheckCircle2, MapPin, Navigation, Shield, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { Incident, Road, RoadStats } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

const LeafletMap = dynamic(() => import("@/components/LeafletMap"), { ssr: false });

export default function LandingPage() {
  const [roads, setRoads] = useState<Road[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [stats, setStats] = useState<RoadStats | null>(null);

  useEffect(() => {
    apiFetch<Road[]>("/api/roads", {}, "roads_preview").then(setRoads).catch(() => {});
    apiFetch<Incident[]>("/api/incidents?limit=15", {}, "incidents_preview").then(setIncidents).catch(() => {});
    apiFetch<RoadStats>("/api/roads/stats", {}, "stats_preview").then(setStats).catch(() => {});
  }, []);

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-[#071224] via-[#0c1b33] to-[#13294b] text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Shield className="h-3.5 w-3.5" />
              North East India Flood &amp; Road Accessibility Intelligence
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Know Which Roads Are Safe Before You Travel.
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
              Real-time flood intelligence and road accessibility information powered by community reports,
              geographical data, and AI. Know the Road. Avoid the Risk. Reach Safely.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/map"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow hover:bg-emerald-500 transition"
              >
                <MapPin className="h-4 w-4" /> Explore Live Map
              </Link>
              <Link
                href="/report"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-800/70 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700 transition"
              >
                <AlertTriangle className="h-4 w-4 text-amber-400" /> Report a Road Issue
              </Link>
              <Link
                href="/routes"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-3 text-sm font-medium text-slate-200 hover:bg-slate-800 transition"
              >
                <Navigation className="h-4 w-4" /> Check Safe Routes
              </Link>
            </div>

            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-800">
                <div>
                  <div className="text-2xl font-bold text-white">{stats.total_roads}</div>
                  <div className="text-xs text-slate-400">Monitored Roads</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-emerald-400">{stats.accessible_roads}</div>
                  <div className="text-xs text-slate-400">Accessible</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-amber-400">{stats.caution_roads}</div>
                  <div className="text-xs text-slate-400">Caution</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-red-400">{stats.blocked_roads}</div>
                  <div className="text-xs text-slate-400">Blocked</div>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/60 p-3 shadow-2xl">
              <div className="flex items-center justify-between px-2 pb-2 text-xs text-slate-300">
                <span className="font-semibold">Live Corridor Preview (North East India)</span>
                <Link href="/map" className="text-emerald-400 hover:underline inline-flex items-center gap-1">
                  Open Full Map <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <LeafletMap roads={roads} incidents={incidents} heightClass="h-[360px]" zoom={6} center={[26.15, 92.4]} />
            </div>
          </div>
        </div>
      </section>

      {/* Road Status Classification Guide */}
      <section className="mx-auto max-w-7xl px-4 py-14">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-2xl font-bold text-slate-900">4-State Road Accessibility Classification</h2>
          <p className="mt-2 text-sm text-slate-600">
            TerraNex never assumes an unverified road is safe. Every monitored road segment displays its current status,
            information confidence score (0&ndash;100), and verification timestamp.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              status: "ACCESSIBLE",
              desc: "Road is reported usable with no significant obstruction. Displays latest verification time.",
            },
            {
              status: "CAUTION",
              desc: "Partial flooding, waterlogging, potholes, or debris present. Travel may be risky.",
            },
            {
              status: "BLOCKED",
              desc: "Completely flooded, damaged, or obstructed. Vehicles cannot safely pass.",
            },
            {
              status: "UNKNOWN",
              desc: "No reliable recent information or reports expired. Never assumed safe.",
            },
          ].map((item) => (
            <div key={item.status} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <StatusBadge status={item.status} />
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How TerraNex Works */}
      <section className="bg-white border-y border-slate-200 py-14">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="text-2xl font-bold text-slate-900 text-center mb-10">How TerraNex Works</h2>
          <div className="grid md:grid-cols-3 gap-8">
            <div className="space-y-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <MapPin className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-slate-900">1. Community &amp; Field Observations</h3>
              <p className="text-sm text-slate-600">
                Travelers and verified reporters submit GPS-tagged flood, waterlogging, or landslide observations &mdash; even offline.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-slate-900">2. AI Analysis &amp; Freshness Scoring</h3>
              <p className="text-sm text-slate-600">
                Our intelligence engine classifies incidents, clusters duplicates, flags conflicting reports, and decays stale confidence automatically.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-slate-900">3. Authority Verification &amp; Alerts</h3>
              <p className="text-sm text-slate-600">
                Authorities review evidence, verify road closures, and broadcast real-time alerts and alternative route advisories.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
