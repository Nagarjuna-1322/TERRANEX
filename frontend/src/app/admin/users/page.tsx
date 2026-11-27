"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import type { User } from "@/lib/types";

export default function AdminUsersPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<User[]>([]);

  const load = () => {
    apiFetch<User[]>("/api/admin/users").then(setUsers).catch(() => {});
  };

  useEffect(() => {
    if (user?.role === "admin") load();
  }, [user]);

  const updateRole = async (id: number, role: string) => {
    await apiFetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    });
    load();
  };

  const toggleActive = async (id: number, isActive: boolean) => {
    await apiFetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: !isActive }),
    });
    load();
  };

  if (!user || user.role !== "admin") {
    return <div className="mx-auto max-w-xl px-4 py-16 text-center text-red-700 font-semibold">Administrator access required.</div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">User &amp; Reporter Management</h1>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Reliability</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3 font-medium text-slate-900">{u.name}</td>
                <td className="px-4 py-3 text-slate-600">{u.email}</td>
                <td className="px-4 py-3">
                  <select
                    value={u.role}
                    onChange={(e) => updateRole(u.id, e.target.value)}
                    className="rounded border border-slate-300 px-2 py-1 text-xs"
                  >
                    <option value="public_user">Public User</option>
                    <option value="verified_reporter">Verified Reporter</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td className="px-4 py-3">{(u.reliability_score * 100).toFixed(0)}%</td>
                <td className="px-4 py-3">{u.is_active ? "Active" : "Suspended"}</td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => toggleActive(u.id, u.is_active)}
                    className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-50"
                  >
                    {u.is_active ? "Suspend" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
