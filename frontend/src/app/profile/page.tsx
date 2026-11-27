"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name || "");
  const [district, setDistrict] = useState(user?.district || "");
  const [state, setState] = useState(user?.state || "");
  const [saved, setSaved] = useState(false);

  if (!user) return <div className="mx-auto max-w-xl px-4 py-12 text-center text-slate-600">Sign in to view your profile.</div>;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/auth/me", {
      method: "PUT",
      body: JSON.stringify({ name: name || user.name, district, state }),
    });
    await refreshUser();
    setSaved(true);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">User Profile</h1>
        <Link href="/settings" className="text-sm font-medium text-emerald-700 hover:underline">
          Notification Settings &rarr;
        </Link>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 rounded-lg p-4 border border-slate-200">
          <div><strong>Email:</strong> {user.email}</div>
          <div><strong>Role:</strong> {user.role.replace("_", " ")}</div>
          <div><strong>Verification:</strong> {user.verification_status}</div>
          <div><strong>Reliability Score:</strong> {(user.reliability_score * 100).toFixed(0)}%</div>
        </div>

        {saved && <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">Profile updated.</div>}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Full Name</label>
            <input type="text" value={name || user.name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">District</label>
              <input type="text" value={district || user.district || ""} onChange={(e) => setDistrict(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">State</label>
              <input type="text" value={state || user.state || ""} onChange={(e) => setState(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <button type="submit" className="rounded-lg bg-[#0c1b33] px-5 py-2 text-sm font-semibold text-white">
            Save Changes
          </button>
        </form>
      </div>
    </div>
  );
}
