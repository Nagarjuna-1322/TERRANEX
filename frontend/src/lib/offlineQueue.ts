import { apiFetch } from "./api";

export interface QueuedReport {
  client_report_id: string;
  incident_type: string;
  title?: string;
  description: string;
  latitude: number;
  longitude: number;
  road_id?: number;
  road_name_input?: string;
  district?: string;
  state?: string;
  reported_accessibility: "ACCESSIBLE" | "CAUTION" | "BLOCKED" | "UNKNOWN";
  vehicle_passability: string;
  water_level_cm?: number;
  obstructions?: string;
  observed_at: string;
  queued_at: string;
}

const DB_NAME = "terranex-offline-db";
const STORE_NAME = "pending_reports";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "client_report_id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineReport(report: QueuedReport): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(report);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getQueuedReports(): Promise<QueuedReport[]> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result as QueuedReport[]);
    req.onerror = () => reject(req.error);
  });
}

export async function clearQueuedReports(ids: string[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    ids.forEach((id) => store.delete(id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function syncQueuedReports(): Promise<number> {
  const pending = await getQueuedReports();
  if (pending.length === 0) return 0;

  const payload = {
    reports: pending.map(({ queued_at: _q, ...rest }) => rest),
  };
  await apiFetch("/api/incidents/sync-offline", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  await clearQueuedReports(pending.map((p) => p.client_report_id));
  return pending.length;
}
