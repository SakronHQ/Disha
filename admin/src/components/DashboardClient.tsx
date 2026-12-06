"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { DeviceRow } from "./LiveMap";
import IncidentActions from "./IncidentActions";

const LiveMap = dynamic(() => import("./LiveMap"), { ssr: false });

interface IncidentRow {
  id: string;
  device_id: string;
  status: string;
  lat: number | null;
  lng: number | null;
  motion_state: string | null;
  triggered_at_ms: number;
}

interface StatePayload {
  nowMs: number;
  devices: DeviceRow[];
  incidents: IncidentRow[];
}

function playSosBeep() {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "square";
  osc.frequency.value = 880;
  gain.gain.value = 0.08;
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.25);
  setTimeout(() => ctx.close().catch(() => {}), 400);
}

export default function DashboardClient() {
  const [data, setData] = useState<StatePayload>({ nowMs: Date.now(), devices: [], incidents: [] });
  const [soundEnabled, setSoundEnabled] = useState(true);
  const lastAlertedIdRef = useRef<string | null>(null);

  async function fetchState() {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) return;
      const json: StatePayload = await res.json();
      setData(json);

      const active = json.incidents.find((i) => i.status === "active");
      if (active) {
        if (soundEnabled) playSosBeep();
        if (lastAlertedIdRef.current !== active.id) {
          lastAlertedIdRef.current = active.id;
          if ("Notification" in window && Notification.permission === "granted") {
            new Notification("Disha SOS Alert", {
              body: `Device ${active.device_id} triggered SOS (${active.motion_state ?? "UNKNOWN"})`,
            });
          }
        }
      }
    } catch {
      // ignore transient network errors during 2s polling
    }
  }

  useEffect(() => {
    fetchState();
    const id = setInterval(fetchState, 2000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundEnabled]);

  const activeIncidents = data.incidents.filter((i) => i.status === "active");
  const onlineCount = data.devices.filter((d) => data.nowMs - d.last_seen_ms < 30_000).length;

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <div>
          <h1 className="text-xl font-semibold">Disha Operations Console</h1>
          <p className="text-sm text-zinc-500">Live SQLite + Leaflet Monitor (2s polling)</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setSoundEnabled((v) => !v);
              if (!soundEnabled) playSosBeep();
              if ("Notification" in window && Notification.permission === "default") {
                Notification.requestPermission();
              }
            }}
            className="rounded border border-zinc-300 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
          >
            {soundEnabled ? "Sound: ON" : "Sound: OFF"}
          </button>
          <span className="rounded bg-emerald-600/10 px-2.5 py-1 text-xs font-medium text-emerald-500">
            Live
          </span>
        </div>
      </header>

      {activeIncidents.length > 0 && (
        <div className="rounded-lg border border-red-600 bg-red-600/10 p-4 text-red-600">
          <div className="font-semibold">ACTIVE SOS ALERT ({activeIncidents.length})</div>
          <div className="text-sm">
            Device {activeIncidents[0].device_id} • Motion: {activeIncidents[0].motion_state ?? "UNKNOWN"}
          </div>
        </div>
      )}

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard label="Devices" value={data.devices.length} />
        <KpiCard label="Online (<30s)" value={onlineCount} />
        <KpiCard label="Active SOS" value={activeIncidents.length} danger={activeIncidents.length > 0} />
        <KpiCard label="Total Incidents" value={data.incidents.length} />
      </section>

      <LiveMap devices={data.devices} />

      <section className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="mb-3 text-base font-semibold">Live Device & MPU6050 Telemetry</h2>
        {data.devices.length === 0 ? (
          <p className="text-sm text-zinc-500">Waiting for ESP32-S3 POST to /api/ingest...</p>
        ) : (
          <div className="space-y-3">
            {data.devices.map((d) => (
              <div
                key={d.device_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-zinc-200 p-3 text-xs dark:border-zinc-800"
              >
                <div>
                  <span className="font-mono text-sm font-semibold">{d.device_id}</span>
                  <span className="ml-2 text-zinc-500">
                    Bat: {d.battery_pct}% • GPS: {d.gps_valid ? `${d.lat?.toFixed(5)}, ${d.lng?.toFixed(5)}` : "Wait"} (Sats: {d.satellites})
                  </span>
                </div>
                <div className="font-mono text-zinc-400">
                  {d.motion_state} | A({d.ax.toFixed(2)},{d.ay.toFixed(2)},{d.az.toFixed(2)}g) G({d.gx.toFixed(0)},{d.gy.toFixed(0)},{d.gz.toFixed(0)}°/s)
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="mb-3 text-base font-semibold">Emergency Incidents</h2>
        {data.incidents.length === 0 ? (
          <p className="text-sm text-zinc-500">No emergency incidents recorded.</p>
        ) : (
          <div className="space-y-2">
            {data.incidents.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded border border-zinc-200 p-3 dark:border-zinc-800"
              >
                <div>
                  <div className="font-mono text-sm font-medium">{ev.id}</div>
                  <div className="text-xs text-zinc-500">
                    {ev.device_id} • {ev.status} • {ev.motion_state ?? "UNKNOWN"}
                  </div>
                </div>
                <IncidentActions eventId={ev.id} status={ev.status} />
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function KpiCard({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${danger ? "text-red-600" : ""}`}>{value}</div>
    </div>
  );
}
