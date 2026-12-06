import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const deviceId = typeof body.deviceId === "string" && body.deviceId ? body.deviceId : "";
  if (!deviceId) {
    return NextResponse.json({ error: "Missing deviceId" }, { status: 400 });
  }

  const nowMs = Date.now();
  const isSos = Boolean(body.isSos);
  const eventId = Number(body.eventId ?? 0);
  const gpsValid = Boolean(body.gpsValid);
  const lat = typeof body.lat === "number" ? body.lat : null;
  const lng = typeof body.lng === "number" ? body.lng : null;
  const motionState = String(body.motionState ?? "UNKNOWN");

  const db = getDb();
  db.prepare(`
    INSERT INTO devices (
      device_id, lat, lng, gps_valid, speed_mps, satellites,
      ax, ay, az, gx, gy, gz, motion_state, battery_pct, sos_active, last_seen_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(device_id) DO UPDATE SET
      lat = COALESCE(excluded.lat, devices.lat),
      lng = COALESCE(excluded.lng, devices.lng),
      gps_valid = excluded.gps_valid,
      speed_mps = excluded.speed_mps,
      satellites = excluded.satellites,
      ax = excluded.ax,
      ay = excluded.ay,
      az = excluded.az,
      gx = excluded.gx,
      gy = excluded.gy,
      gz = excluded.gz,
      motion_state = excluded.motion_state,
      battery_pct = excluded.battery_pct,
      sos_active = excluded.sos_active,
      last_seen_ms = excluded.last_seen_ms
  `).run(
    deviceId,
    lat,
    lng,
    gpsValid ? 1 : 0,
    Number(body.speedMps ?? 0),
    Number(body.satellites ?? 0),
    Number(body.ax ?? 0),
    Number(body.ay ?? 0),
    Number(body.az ?? 1),
    Number(body.gx ?? 0),
    Number(body.gy ?? 0),
    Number(body.gz ?? 0),
    motionState,
    Number(body.batteryPct ?? 0),
    isSos ? 1 : 0,
    nowMs
  );

  if (isSos) {
    const incId = eventId ? `${deviceId}_${eventId}` : `${deviceId}_${nowMs}`;
    db.prepare(`
      INSERT INTO incidents (id, device_id, status, lat, lng, motion_state, triggered_at_ms, updated_at_ms)
      VALUES (?, ?, 'active', ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        lat = COALESCE(excluded.lat, incidents.lat),
        lng = COALESCE(excluded.lng, incidents.lng),
        motion_state = excluded.motion_state,
        updated_at_ms = excluded.updated_at_ms
    `).run(incId, deviceId, lat, lng, motionState, nowMs, nowMs);
  }

  const row = db
    .prepare("SELECT admin_message, admin_message_at_ms FROM devices WHERE device_id = ?")
    .get(deviceId) as { admin_message?: string; admin_message_at_ms?: number } | undefined;

  return NextResponse.json({
    ok: true,
    message: row?.admin_message ?? "",
    messageAtMs: row?.admin_message_at_ms ?? 0,
  });
}
