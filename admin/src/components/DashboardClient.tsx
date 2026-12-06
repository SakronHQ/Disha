"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  LayoutDashboard,
  MapPin,
  Menu,
  Moon,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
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
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
  const [dark, setDark] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"overview" | "sos" | "telemetry">("overview");
  const [msgText, setMsgText] = useState("");
  const [msgStatus, setMsgStatus] = useState<string | null>(null);
  const lastAlertedIdRef = useRef<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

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
            new Notification("SOS BD Alert", {
              body: `Device ${active.device_id} triggered SOS (${active.motion_state ?? "UNKNOWN"})`,
            });
          }
        }
      }
    } catch {
      // ignore transient network errors
    }
  }

  useEffect(() => {
    fetchState();
    const id = setInterval(fetchState, 2000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundEnabled]);

  const activeIncidents = data.incidents.filter((i) => i.status === "active");
  const resolvedCount = data.incidents.filter((i) => i.status === "resolved").length;
  const onlineCount = data.devices.filter((d) => data.nowMs - d.last_seen_ms < 30_000).length;
  const primaryDevice = data.devices[0] ?? null;
  const primaryOnline = primaryDevice ? data.nowMs - primaryDevice.last_seen_ms < 30_000 : false;

  const navItems = [
    { id: "overview" as const, label: "Dashboard", icon: LayoutDashboard },
    { id: "sos" as const, label: "SOS Sessions", icon: AlertTriangle },
    { id: "telemetry" as const, label: "Telemetry", icon: Activity },
  ];

  const stats = [
    {
      name: "Active SOS",
      value: activeIncidents.length,
      icon: AlertCircle,
      desc: "Emergencies requiring attention",
      color: "text-red-500 bg-red-500/10 border-red-500/20",
      pulse: activeIncidents.length > 0,
    },
    {
      name: "Online Devices",
      value: onlineCount,
      icon: Wifi,
      desc: "Heartbeat within 30s",
      color: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20",
      pulse: false,
    },
    {
      name: "Resolved Cases",
      value: resolvedCount,
      icon: CheckCircle2,
      desc: "Safely resolved incidents",
      color: "text-green-500 bg-green-500/10 border-green-500/20",
      pulse: false,
    },
    {
      name: "Total Incidents",
      value: data.incidents.length,
      icon: Activity,
      desc: "Recorded in SQLite",
      color: "text-orange-500 bg-orange-500/10 border-orange-500/20",
      pulse: false,
    },
  ];

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-border bg-card transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center gap-3 border-b border-border px-5">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/20 bg-red-500/10 text-red-500">
            <Activity className="h-5 w-5" />
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-bold tracking-tight">SOS BD</span>
            <span className="font-mono text-[10px] leading-none tracking-[0.16em] text-muted-foreground">
              COMMAND CENTER
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="ml-auto rounded-lg p-2 text-muted-foreground hover:bg-muted lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          <p className="px-3 pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Operations
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileOpen(false);
                }}
                className={`relative flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary" />}
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-base font-semibold tracking-tight">Overview</h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 sm:flex">
              <Wifi className="h-3.5 w-3.5" />
              <span>Live sync</span>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playSosBeep();
                if ("Notification" in window && Notification.permission === "default") {
                  Notification.requestPermission();
                }
              }}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              <span className="hidden sm:inline">{soundEnabled ? "Sound ON" : "Sound OFF"}</span>
            </button>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle theme"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
          {/* Hero Operations Banner */}
          <section className="relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
            <div className="absolute inset-y-0 left-0 w-1 bg-red-500" />
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      activeIncidents.length > 0 ? "bg-red-500 animate-ping" : "bg-emerald-500"
                    }`}
                  />
                  Live operations status
                </div>
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {activeIncidents.length > 0
                    ? `${activeIncidents.length} active ${
                        activeIncidents.length === 1 ? "emergency" : "emergencies"
                      } require attention`
                    : "All systems clear"}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Realtime GPS, MPU6050 telemetry & SOS alerts from ESP32-S3 hardware.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("sos")}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Open incident queue
              </button>
            </div>
          </section>

          {/* KPI Grid */}
          {activeTab === "overview" && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {stats.map((s) => {
                const Icon = s.icon;
                return (
                  <div
                    key={s.name}
                    className="flex min-h-32 flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-tight text-muted-foreground">
                        {s.name}
                      </span>
                      <div className={`flex h-8 w-8 items-center justify-center rounded-lg border ${s.color}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <div className="mt-4 flex items-baseline gap-2">
                      <span className="font-mono text-3xl font-bold tabular-nums">{s.value}</span>
                      {s.pulse && <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-ping" />}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{s.desc}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Hardware Heartbeat Strip */}
          {activeTab !== "sos" && (
            <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                    primaryOnline
                      ? "bg-emerald-500/10 text-emerald-500"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {primaryOnline ? <Wifi className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}
                </div>
                <div>
                  <h3 className="text-sm font-semibold">
                    SOS device · {primaryDevice?.device_id ?? "disha-dev-001"}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {primaryDevice
                      ? `Last seen ${Math.max(
                          0,
                          Math.floor((data.nowMs - primaryDevice.last_seen_ms) / 1000)
                        )}s ago · Battery ${primaryDevice.battery_pct}% · Sats ${primaryDevice.satellites}`
                      : "Waiting for ESP32-S3 POST to /api/ingest..."}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                  primaryOnline
                    ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-500"
                    : "border-border bg-muted/40 text-muted-foreground"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    primaryOnline ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground/60"
                  }`}
                />
                {primaryOnline ? "Online" : "Offline"}
              </span>
            </section>
          )}

          {/* Live Map + Live MPU6050 Readings */}
          {activeTab !== "sos" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-border bg-card p-4 shadow-sm">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <MapPin className="h-4 w-4 text-primary" />
                  <span>Live GPS Location (Leaflet)</span>
                </div>
                <LiveMap devices={data.devices} />
              </section>

              <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Activity className="h-4 w-4 text-primary" />
                    <span>Live MPU6050 Telemetry</span>
                  </div>
                  {primaryDevice && (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <BatteryCharging className="h-3.5 w-3.5" />
                      {primaryDevice.battery_pct}%
                    </span>
                  )}
                </div>

                {primaryDevice ? (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl border border-border bg-muted/30 p-3">
                      <div className="text-muted-foreground">Motion State</div>
                      <div className="mt-1 font-mono text-sm font-bold">{primaryDevice.motion_state}</div>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/30 p-3">
                      <div className="text-muted-foreground">GPS Fix</div>
                      <div className="mt-1 font-mono text-sm font-bold">
                        {primaryDevice.gps_valid && primaryDevice.lat !== null
                          ? `${primaryDevice.lat.toFixed(4)}, ${primaryDevice.lng?.toFixed(4)}`
                          : `Wait (${primaryDevice.satellites} sats)`}
                      </div>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/30 p-3">
                      <div className="text-muted-foreground">Accel (g)</div>
                      <div className="mt-1 font-mono text-sm font-semibold">
                        X:{primaryDevice.ax.toFixed(2)} Y:{primaryDevice.ay.toFixed(2)} Z:
                        {primaryDevice.az.toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/30 p-3">
                      <div className="text-muted-foreground">Gyro (°/s)</div>
                      <div className="mt-1 font-mono text-sm font-semibold">
                        X:{primaryDevice.gx.toFixed(0)} Y:{primaryDevice.gy.toFixed(0)} Z:
                        {primaryDevice.gz.toFixed(0)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No telemetry received yet.</p>
                )}

                <form
                  className="mt-4 flex gap-2 border-t border-border pt-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setMsgStatus(null);
                    const targetId = primaryDevice?.device_id ?? "disha-dev-001";
                    const res = await fetch("/api/message", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ deviceId: targetId, message: msgText }),
                    });
                    if (res.ok) {
                      setMsgStatus("Queued for ESP32 OLED");
                      setMsgText("");
                      fetchState();
                    }
                  }}
                >
                  <input
                    value={msgText}
                    onChange={(e) => setMsgText(e.target.value)}
                    maxLength={64}
                    placeholder="Send message to 1.3in OLED..."
                    className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                  >
                    Send
                  </button>
                </form>
                {msgStatus && <p className="mt-1.5 text-[11px] text-emerald-500">{msgStatus}</p>}
              </section>
            </div>
          )}

          {/* Incidents Queue */}
          {activeTab !== "telemetry" && (
            <section className="overflow-hidden rounded-2xl border border-red-500/20 bg-card shadow-sm">
              <div className="flex items-center justify-between border-b border-border p-5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <AlertCircle
                    className={`h-4 w-4 ${activeIncidents.length ? "text-red-500" : "text-muted-foreground"}`}
                  />
                  <span>SOS Incidents Queue</span>
                </div>
              </div>
              <div className="p-5">
                {data.incidents.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No emergency incidents recorded.</p>
                ) : (
                  <div className="space-y-3">
                    {data.incidents.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
                      >
                        <div>
                          <div className="font-mono text-sm font-medium">{ev.id}</div>
                          <div className="text-xs text-muted-foreground">
                            {ev.device_id} · {ev.status} · {ev.motion_state ?? "UNKNOWN"}
                          </div>
                        </div>
                        <IncidentActions eventId={ev.id} status={ev.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
