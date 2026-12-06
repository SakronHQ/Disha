import { NextRequest, NextResponse } from "next/server";
import { getAdminApp } from "@/lib/firebase-admin";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  // ponytail: open-admin mode requested by user; add requireAdminSession() before production
  const { id } = await context.params;
  const { action, responder } = await req.json();
  const db = getAdminApp().firestore();
  const ref = db.collection("emergency_events").doc(id);
  const nowMs = Date.now();

  if (action === "acknowledge") {
    await ref.update({ status: "acknowledged", ackByUid: "admin-console", ackAtMs: nowMs });
  } else if (action === "resolve") {
    await ref.update({ status: "resolved", resolvedByUid: "admin-console", resolvedAtMs: nowMs });
  } else if (action === "assign" && typeof responder === "string") {
    await ref.update({ assignedResponder: responder });
  } else {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  await db.collection("audit_logs").add({
    actorUid: "admin-console",
    action: `ADMIN_${String(action).toUpperCase()}`,
    targetId: id,
    metadata: { responder: responder ?? null },
    timestampMs: nowMs,
  });

  return NextResponse.json({ ok: true });
}
