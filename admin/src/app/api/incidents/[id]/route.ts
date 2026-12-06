import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { action } = await req.json();
  const db = getDb();
  const nowMs = Date.now();

  if (action === "acknowledge") {
    db.prepare("UPDATE incidents SET status = 'acknowledged', updated_at_ms = ? WHERE id = ?").run(
      nowMs,
      id
    );
  } else if (action === "resolve") {
    const inc = db.prepare("SELECT device_id FROM incidents WHERE id = ?").get(id) as
      | { device_id: string }
      | undefined;
    db.prepare("UPDATE incidents SET status = 'resolved', updated_at_ms = ? WHERE id = ?").run(
      nowMs,
      id
    );
    if (inc) {
      db.prepare("UPDATE devices SET sos_active = 0 WHERE device_id = ?").run(inc.device_id);
    }
  } else {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
