"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";

export default function SettingsPage() {
  const { user } = useAuth();
  const [inApp, setInApp] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(false);
  const [pushAlerts, setPushAlerts] = useState(false);
  const [preferredLocation, setPreferredLocation] = useState("Guwahati, Assam");
  const [alertRadiusKm, setAlertRadiusKm] = useState(25);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user) return;
    apiFetch<{
      notification_settings: { in_app?: boolean; email?: boolean; push?: boolean };
      preferred_location?: string;
      alert_radius_km?: number;
    }>("/api/auth/preferences")
      .then((p) => {
        setInApp(Boolean(p.notification_settings?.in_app ?? true));
        setEmailAlerts(Boolean(p.notification_settings?.email ?? false));
        setPushAlerts(Boolean(p.notification_settings?.push ?? false));
        if (p.preferred_location) setPreferredLocation(p.preferred_location);
        if (p.alert_radius_km) setAlertRadiusKm(p.alert_radius_km);
      })
      .catch(() => {});
  }, [user]);

  if (!user) return <div className="mx-auto max-w-xl px-4 py-12 text-center text-slate-600">Sign in to manage settings.</div>;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/auth/preferences", {
      method: "PUT",
      body: JSON.stringify({
        notification_settings: { in_app: inApp, email: emailAlerts, push: pushAlerts },
        preferred_location: preferredLocation,
        alert_radius_km: Number(alertRadiusKm),
      }),
    });
    setSaved(true);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">User Settings &amp; Alert Preferences</h1>
      {saved && <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">Preferences saved.</div>}
      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={inApp} onChange={(e) => setInApp(e.target.checked)} />
            In-App Road Closure &amp; Flood Alerts
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={emailAlerts} onChange={(e) => setEmailAlerts(e.target.checked)} />
            Email Notifications (when SMTP is configured)
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={pushAlerts} onChange={(e) => setPushAlerts(e.target.checked)} />
            Browser Push Notifications
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Preferred Monitoring Location</label>
          <input type="text" value={preferredLocation} onChange={(e) => setPreferredLocation(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Alert Radius (km)</label>
          <input type="number" min={1} max={500} value={alertRadiusKm} onChange={(e) => setAlertRadiusKm(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <button type="submit" className="rounded-lg bg-[#0c1b33] px-5 py-2 text-sm font-semibold text-white">
          Save Preferences
        </button>
      </form>
    </div>
  );
}
