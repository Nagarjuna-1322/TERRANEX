import React from "react";
import Link from "next/link";

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 space-y-8">
      <div className="rounded-2xl bg-[#071224] p-8 text-white">
        <h1 className="text-3xl font-bold">About TerraNex</h1>
        <p className="mt-2 text-slate-300">
          Know the Road. Avoid the Risk. Reach Safely.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 text-sm text-slate-700 leading-relaxed">
        <h2 className="text-xl font-bold text-slate-900">Our Mission</h2>
        <p>
          TerraNex is an AI-powered flood intelligence and road accessibility platform built to answer one critical
          public-safety question during monsoons, flash floods, and landslides: <strong>Can I safely use this road right now?</strong>
        </p>
        <p>
          Initially focused on India&apos;s North Eastern Region (Assam, Meghalaya, Arunachal Pradesh, Manipur, Nagaland,
          Tripura, Mizoram, and Sikkim), the architecture is designed to scale to any flood-prone region.
        </p>

        <h2 className="text-xl font-bold text-slate-900 pt-3">Transparency &amp; Confidence Scoring</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li><strong>Information Confidence vs. Physical Safety:</strong> TerraNex&apos;s 0&ndash;100 confidence score measures how recent, corroborated, and verified available reports are &mdash; it never guarantees physical road safety.</li>
          <li><strong>Freshness Decay:</strong> When reports age past configurable thresholds without re-verification, road statuses automatically transition to <code>UNKNOWN</code> rather than showing stale assumptions.</li>
          <li><strong>External Weather Attribution:</strong> Rainfall data is retrieved via the Open-Meteo API with source attribution and graceful offline fallback.</li>
          <li><strong>Baseline Demonstration Data:</strong> Initial corridor geometries in the North East are clearly marked as baseline demonstration segments until live municipal feeds are connected.</li>
        </ul>

        <div className="pt-4">
          <Link href="/map" className="inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500">
            Explore Live Accessibility Map
          </Link>
        </div>
      </div>
    </div>
  );
}
