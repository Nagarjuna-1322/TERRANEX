"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import type { NotificationItem } from "@/lib/types";

export default function NotificationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);

  const load = () => {
    apiFetch<{ items: NotificationItem[] }>("/api/notifications")
      .then((res) => setItems(res.items))
      .catch(() => {});
  };

  useEffect(() => {
    if (user) load();
  }, [user]);

  const markRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: "POST" });
    load();
  };

  const markAll = async () => {
    await apiFetch("/api/notifications/read-all", { method: "POST" });
    load();
  };

  if (!user) return <div className="mx-auto max-w-xl px-4 py-12 text-center text-slate-600">Sign in to view notifications.</div>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Notifications &amp; Road Alerts</h1>
        <button onClick={markAll} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
          <CheckCheck className="h-4 w-4 text-emerald-600" /> Mark All Read
        </button>
      </div>

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">No notifications yet.</div>
        ) : (
          items.map((n) => (
            <div key={n.id} className={`rounded-xl border p-4 flex items-start justify-between gap-4 ${n.read_status ? "bg-white border-slate-200" : "bg-sky-50/70 border-sky-200"}`}>
              <div>
                <div className="font-semibold text-sm text-slate-900">{n.title}</div>
                <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                <div className="text-[11px] text-slate-400 mt-1.5">
                  {new Date(n.created_at).toLocaleString()}
                  {n.incident_id && (
                    <> &bull; <Link href={`/incidents/${n.incident_id}`} className="text-emerald-700 hover:underline">View Incident</Link></>
                  )}
                </div>
              </div>
              {!n.read_status && (
                <button onClick={() => markRead(n.id)} className="text-xs font-semibold text-sky-700 hover:underline shrink-0">
                  Mark read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
