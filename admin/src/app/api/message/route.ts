import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  const { deviceId, message } = await req.json();
  if (typeof deviceId !== "string" || !deviceId || typeof message !== "string") {
    return NextResponse.json({ error: "Missing deviceId or message" }, { status: 400 });
  }

  const trimmed = message.trim().slice(0, 64);
  const nowMs = Date.now();
  const db = getDb();

  db.prepare(`
    INSERT INTO devices (device_id, admin_message, admin_message_at_ms, last_seen_ms)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(device_id) DO UPDATE SET
      admin_message = excluded.admin_message,
      admin_message_at_ms = excluded.admin_message_at_ms
  `).run(deviceId, trimmed, nowMs, nowMs);

  return NextResponse.json({ ok: true, message: trimmed, messageAtMs: nowMs });
}
