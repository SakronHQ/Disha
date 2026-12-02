import { NextRequest, NextResponse } from "next/server";
import { getAdminApp, requireAdminSession } from "@/lib/firebase-admin";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const adminUser = await requireAdminSession();
  if (!adminUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const { revoked } = await req.json();
  const db = getAdminApp().firestore();

  await db.collection("devices").doc(id).update({ revoked: Boolean(revoked) });
  await db.collection("audit_logs").add({
    actorUid: adminUser.uid,
    action: revoked ? "DEVICE_REVOKED" : "DEVICE_RESTORED",
    targetId: id,
    timestampMs: Date.now(),
  });

  return NextResponse.json({ ok: true });
}
