"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import { statusColorHex } from "./StatusBadge";
import type { Incident, Road } from "@/lib/types";

interface LeafletMapProps {
  roads?: Road[];
  incidents?: Incident[];
  routePolylines?: Array<{ polyline: [number, number][]; status: string; label: string }>;
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  selectedPin?: [number, number] | null;
  onSelectRoad?: (road: Road) => void;
  onSelectIncident?: (incident: Incident) => void;
  onMapClick?: (lat: number, lng: number) => void;
}

export default function LeafletMap({
  roads = [],
  incidents = [],
  routePolylines = [],
  center = [26.1445, 91.7362],
  zoom = 7,
  heightClass = "h-[520px]",
  selectedPin = null,
  onSelectRoad,
  onSelectIncident,
  onMapClick,
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    if (onMapClick) {
      map.on("click", (e: L.LeafletMouseEvent) => {
        onMapClick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.setView(center, zoom);
    }
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // Draw road polylines
    roads.forEach((road) => {
      const coords = road.geometry?.coordinates || [];
      if (coords.length < 2) return;
      const latLngs: [number, number][] = coords.map(([lng, lat]) => [lat, lng]);
      const color = statusColorHex(road.status_info?.status);

      const line = L.polyline(latLngs, {
        color,
        weight: 6,
        opacity: 0.88,
      });

      line.bindTooltip(
        `<div style="font-size:12px"><strong>${road.road_name}</strong><br/>Status: <b>${
          road.status_info?.status || "UNKNOWN"
        }</b> (${Math.round(road.status_info?.confidence_score || 0)}% conf.)</div>`,
        { sticky: true }
      );

      line.on("click", () => {
        if (onSelectRoad) onSelectRoad(road);
      });
      line.addTo(group);
    });

    // Draw route polylines if any
    routePolylines.forEach((rt) => {
      if (rt.polyline.length < 2) return;
      const color = statusColorHex(rt.status);
      const rLine = L.polyline(rt.polyline, {
        color,
        weight: 5,
        dashArray: rt.status === "ACCESSIBLE" ? undefined : "8, 6",
        opacity: 0.9,
      });
      rLine.bindTooltip(rt.label);
      rLine.addTo(group);
    });

    // Draw incident markers
    incidents.forEach((inc) => {
      const color = statusColorHex(inc.reported_accessibility);
      const marker = L.circleMarker([inc.latitude, inc.longitude], {
        radius: 8,
        color: "#0f172a",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });
      marker.bindPopup(
        `<div style="min-width:180px;font-size:12px">
          <div style="font-weight:700;margin-bottom:4px">${inc.title}</div>
          <div>Type: ${inc.incident_type} | Severity: <b>${inc.severity.toUpperCase()}</b></div>
          <div>Verification: ${inc.verification_status}</div>
          ${inc.water_level_cm ? `<div>Water level: ${inc.water_level_cm} cm</div>` : ""}
        </div>`
      );
      marker.on("click", () => {
        if (onSelectIncident) onSelectIncident(inc);
      });
      marker.addTo(group);
    });

    // Selected pin for reporting
    if (selectedPin) {
      L.circleMarker(selectedPin, {
        radius: 10,
        color: "#0284c7",
        weight: 3,
        fillColor: "#38bdf8",
        fillOpacity: 0.7,
      })
        .bindTooltip("Selected Location", { permanent: true })
        .addTo(group);
    }
  }, [roads, incidents, routePolylines, selectedPin, onSelectRoad, onSelectIncident]);

  return <div ref={containerRef} className={`w-full rounded-xl border border-slate-200 shadow-sm ${heightClass}`} />;
}
