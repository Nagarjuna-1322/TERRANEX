"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  Compass,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Route,
  ShieldCheck,
  User as UserIcon,
  WifiOff,
  X,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";

export function Navbar() {
  const { user, logout, isOnline, pendingOfflineCount, syncNow } = useAuth();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    apiFetch<{ unread_count: number }>("/api/notifications")
      .then((res) => setUnreadCount(res.unread_count))
      .catch(() => {});
  }, [user, pathname]);

  const navLinks = [
    { href: "/map", label: "Live Map", icon: MapPin },
    { href: "/disruptions", label: "Disruptions", icon: AlertTriangle },
    { href: "/routes", label: "Safe Routes", icon: Route },
    { href: "/report", label: "Report Issue", icon: Compass },
    ...(user ? [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }] : []),
    ...(user?.role === "admin" ? [{ href: "/admin", label: "Admin Console", icon: ShieldCheck }] : []),
    { href: "/about", label: "About", icon: null },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800 bg-[#071224] text-white shadow-sm">
      {!isOnline && (
        <div className="flex items-center justify-center gap-2 bg-amber-600 px-4 py-1.5 text-xs font-medium text-white">
          <WifiOff className="h-3.5 w-3.5" />
          Offline Mode: Displaying cached road data. New reports will be queued locally for automatic sync.
        </div>
      )}
      {isOnline && pendingOfflineCount > 0 && (
        <div className="flex items-center justify-center gap-3 bg-sky-700 px-4 py-1.5 text-xs font-medium text-white">
          <span>{pendingOfflineCount} offline report(s) pending sync.</span>
          <button
            onClick={() => syncNow()}
            className="inline-flex items-center gap-1 rounded bg-white/20 px-2 py-0.5 hover:bg-white/30"
          >
            <RefreshCw className="h-3 w-3" /> Sync Now
          </button>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-400 font-bold">
            TN
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-white">TerraNex</span>
            <span className="hidden sm:block text-[10px] uppercase tracking-wider text-slate-400">
              Flood &amp; Road Intelligence
            </span>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-1">
          {navLinks.map((link) => {
            const active = pathname === link.href || (link.href !== "/" && pathname.startsWith(link.href));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  active ? "bg-slate-800 text-emerald-400" : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                }`}
              >
                {link.icon && <link.icon className="h-4 w-4" />}
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-3">
          {user ? (
            <>
              <Link
                href="/notifications"
                className="relative rounded-md p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
                title="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Link>
              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800"
              >
                <UserIcon className="h-4 w-4 text-emerald-400" />
                <span className="max-w-[120px] truncate">{user.name}</span>
              </Link>
              <button
                onClick={() => logout()}
                className="rounded-md p-2 text-slate-400 hover:bg-slate-800 hover:text-red-400"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                Register
              </Link>
            </div>
          )}
        </div>

        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="lg:hidden rounded-md p-2 text-slate-300 hover:bg-slate-800"
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-800 bg-[#0c1b33] px-4 py-3 space-y-1">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className="block rounded-md px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              {link.label}
            </Link>
          ))}
          <div className="pt-2 border-t border-slate-800 flex items-center gap-2">
            {user ? (
              <>
                <Link
                  href="/notifications"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md bg-slate-800 px-3 py-2 text-sm text-white"
                >
                  Alerts ({unreadCount})
                </Link>
                <Link
                  href="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md bg-slate-800 px-3 py-2 text-sm text-white"
                >
                  Profile
                </Link>
                <button
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                  }}
                  className="rounded-md bg-red-900/50 px-3 py-2 text-sm text-red-200"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md bg-slate-800 px-3 py-2 text-sm text-white"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md bg-emerald-600 px-3 py-2 text-sm font-semibold text-white"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
