import { NextRequest, NextResponse } from "next/server";
import { getAdminApp, requireAdminSession } from "@/lib/firebase-admin";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminUser = await requireAdminSession();
  if (!adminUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const { action, responder } = await req.json();
  const db = getAdminApp().firestore();
  const ref = db.collection("emergency_events").doc(id);
  const nowMs = Date.now();

  if (action === "acknowledge") {
    await ref.update({ status: "acknowledged", ackByUid: adminUser.uid, ackAtMs: nowMs });
  } else if (action === "resolve") {
    await ref.update({ status: "resolved", resolvedByUid: adminUser.uid, resolvedAtMs: nowMs });
  } else if (action === "assign" && typeof responder === "string") {
    await ref.update({ assignedResponder: responder });
  } else {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  await db.collection("audit_logs").add({
    actorUid: adminUser.uid,
    action: `ADMIN_${String(action).toUpperCase()}`,
    targetId: id,
    metadata: { responder: responder ?? null },
    timestampMs: nowMs,
  });

  return NextResponse.json({ ok: true });
}
