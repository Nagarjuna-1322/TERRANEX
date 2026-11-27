"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";

interface SettingRow {
  key: string;
  value: string;
  description?: string;
  updated_at: string;
}

export default function AdminSettingsPage() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<SettingRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savedKey, setSavedKey] = useState("");

  const load = () => {
    apiFetch<SettingRow[]>("/api/admin/settings")
      .then((rows) => {
        setSettings(rows);
        const map: Record<string, string> = {};
        rows.forEach((r) => (map[r.key] = r.value));
        setDrafts(map);
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (user?.role === "admin") load();
  }, [user]);

  const handleSave = async (key: string) => {
    await apiFetch(`/api/admin/settings/${key}`, {
      method: "PUT",
      body: JSON.stringify({ value: drafts[key] }),
    });
    setSavedKey(key);
    load();
  };

  if (!user || user.role !== "admin") {
    return <div className="mx-auto max-w-xl px-4 py-16 text-center text-red-700 font-semibold">Administrator access required.</div>;
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">System Thresholds &amp; Freshness Configuration</h1>
        <p className="text-sm text-slate-600">Configure status freshness decay hours, duplicate clustering radius, and conflict windows.</p>
      </div>

      {savedKey && <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">Updated setting: {savedKey}</div>}

      <div className="space-y-3">
        {settings.map((s) => (
          <div key={s.key} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-mono text-xs font-bold text-slate-900">{s.key}</div>
              <div className="text-xs text-slate-500 mt-0.5">{s.description}</div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={drafts[s.key] ?? s.value}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [s.key]: e.target.value }))}
                className="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-right"
              />
              <button onClick={() => handleSave(s.key)} className="rounded-lg bg-[#0c1b33] px-3.5 py-1.5 text-xs font-semibold text-white">
                Save
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
