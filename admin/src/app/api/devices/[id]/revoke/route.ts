import { NextRequest, NextResponse } from "next/server";
import { getAdminApp } from "@/lib/firebase-admin";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  // ponytail: open-admin mode requested by user; add requireAdminSession() before production
  const { id } = await context.params;
  const { revoked } = await req.json();
  const db = getAdminApp().firestore();

  await db.collection("devices").doc(id).update({ revoked: Boolean(revoked) });
  await db.collection("audit_logs").add({
    actorUid: "admin-console",
    action: revoked ? "DEVICE_REVOKED" : "DEVICE_RESTORED",
    targetId: id,
    timestampMs: Date.now(),
  });

  return NextResponse.json({ ok: true });
}
