"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface DeviceRow {
  device_id: string;
  lat: number | null;
  lng: number | null;
  gps_valid: number;
  speed_mps: number;
  satellites: number;
  ax: number;
  ay: number;
  az: number;
  gx: number;
  gy: number;
  gz: number;
  motion_state: string;
  battery_pct: number;
  sos_active: number;
  last_seen_ms: number;
}

export default function LiveMap({ devices }: { devices: DeviceRow[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView([23.8103, 90.4125], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();
    const valid = devices.filter((d) => d.lat !== null && d.lng !== null);
    for (const d of valid) {
      const pos: [number, number] = [d.lat!, d.lng!];
      const color = d.sos_active ? "#dc2626" : d.gps_valid ? "#16a34a" : "#d97706";
      L.circleMarker(pos, {
        radius: d.sos_active ? 11 : 8,
        color,
        fillColor: color,
        fillOpacity: 0.75,
        weight: 2,
      })
        .bindPopup(
          `<b>${d.device_id}</b><br/>${d.sos_active ? "SOS ACTIVE" : d.motion_state}<br/>Bat: ${d.battery_pct}% | Sats: ${d.satellites}`
        )
        .addTo(layer);
    }
    if (valid.length > 0) {
      map.setView([valid[0].lat!, valid[0].lng!], map.getZoom());
    }
  }, [devices]);

  return (
    <div
      ref={containerRef}
      className="h-72 w-full rounded-lg border border-zinc-200 dark:border-zinc-800"
    />
  );
}
