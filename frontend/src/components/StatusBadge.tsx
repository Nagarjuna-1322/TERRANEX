import React from "react";
import type { RoadStatusType } from "@/lib/types";

const STATUS_STYLES: Record<RoadStatusType, { bg: string; text: string; dot: string; label: string }> = {
  ACCESSIBLE: {
    bg: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-800",
    dot: "bg-emerald-600",
    label: "ACCESSIBLE",
  },
  CAUTION: {
    bg: "bg-amber-50 border-amber-200",
    text: "text-amber-800",
    dot: "bg-amber-500",
    label: "CAUTION",
  },
  BLOCKED: {
    bg: "bg-red-50 border-red-200",
    text: "text-red-800",
    dot: "bg-red-600",
    label: "BLOCKED",
  },
  UNKNOWN: {
    bg: "bg-slate-100 border-slate-300",
    text: "text-slate-700",
    dot: "bg-slate-500",
    label: "UNKNOWN",
  },
};

export function StatusBadge({ status }: { status?: string | null }) {
  const key = (status?.toUpperCase() as RoadStatusType) || "UNKNOWN";
  const cfg = STATUS_STYLES[key] || STATUS_STYLES.UNKNOWN;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.bg} ${cfg.text}`}>
      <span className={`h-2 w-2 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

export function statusColorHex(status?: string | null): string {
  switch (status?.toUpperCase()) {
    case "ACCESSIBLE":
      return "#16a34a";
    case "CAUTION":
      return "#d97706";
    case "BLOCKED":
      return "#dc2626";
    default:
      return "#64748b";
  }
}
