import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  const devices = db.prepare("SELECT * FROM devices ORDER BY last_seen_ms DESC").all();
  const incidents = db
    .prepare("SELECT * FROM incidents ORDER BY triggered_at_ms DESC LIMIT 25")
    .all();

  return NextResponse.json({
    nowMs: Date.now(),
    devices,
    incidents,
  });
}
