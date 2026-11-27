export type RoadStatusType = "ACCESSIBLE" | "CAUTION" | "BLOCKED" | "UNKNOWN";

export interface User {
  id: number;
  name: string;
  email: string;
  role: "public_user" | "verified_reporter" | "admin";
  verification_status: string;
  email_verified: boolean;
  is_active: boolean;
  reliability_score: number;
  district?: string | null;
  state?: string | null;
  created_at: string;
}

export interface RoadStatusInfo {
  status: RoadStatusType;
  confidence_score: number;
  evidence_count: number;
  source_type: string;
  reason?: string | null;
  ai_explanation?: string | null;
  last_verified_at?: string | null;
  updated_at: string;
}

export interface Road {
  id: number;
  road_name: string;
  highway_code?: string | null;
  district: string;
  state: string;
  geometry: {
    type: string;
    coordinates: [number, number][];
  };
  center_lat: number;
  center_lng: number;
  length_km: number;
  elevation_m?: number | null;
  near_water_body: boolean;
  water_body_name?: string | null;
  is_demo_baseline: boolean;
  status_info?: RoadStatusInfo | null;
  distance_km?: number | null;
}

export interface RoadStats {
  total_roads: number;
  accessible_roads: number;
  caution_roads: number;
  blocked_roads: number;
  unknown_roads: number;
  active_incidents: number;
  verified_incidents: number;
}

export interface Incident {
  id: number;
  incident_type: string;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  road_id?: number | null;
  road_name_input?: string | null;
  district?: string | null;
  state?: string | null;
  severity: "low" | "moderate" | "high" | "critical";
  reported_accessibility: RoadStatusType;
  vehicle_passability: string;
  water_level_cm?: number | null;
  obstructions?: string | null;
  verification_status: string;
  parent_incident_id?: number | null;
  ai_classification?: string | null;
  ai_confidence: number;
  ai_explanation?: string | null;
  is_conflicting: boolean;
  created_by: number;
  observed_at: string;
  created_at: string;
  updated_at: string;
  distance_km?: number | null;
  evidence?: Array<{ id: number; file_url: string; file_type: string; original_filename: string; created_at: string }>;
  verification_logs?: Array<{ id: number; admin_id: number; action: string; previous_status?: string; new_status: string; remarks?: string; created_at: string }>;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  notification_type: string;
  incident_id?: number | null;
  road_id?: number | null;
  read_status: boolean;
  created_at: string;
}
