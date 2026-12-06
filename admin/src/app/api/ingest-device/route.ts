import { NextRequest, NextResponse } from "next/server";
import * as admin from "firebase-admin";
import { getAdminApp } from "@/lib/firebase-admin";
import { verifyHmacHex } from "@/lib/hmac";

const MOTION_STATES = [
  "STATIONARY",
  "NORMAL_MOVEMENT",
  "RAPID_MOVEMENT",
  "HIGH_IMPACT",
  "UNKNOWN",
];

export async function POST(req: NextRequest) {
  const sig = req.headers.get("x-disha-signature") ?? "";
  const rawBody = await req.text();

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody || "{}");
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { deviceId, eventId, isSos, batteryPct, charging, motionState, gpsValid, lat, lng, speedMps, accuracyM } =
    body;

  if (typeof deviceId !== "string" || !deviceId) {
    return NextResponse.json({ error: "Missing deviceId" }, { status: 400 });
  }

  const db = getAdminApp().firestore();
  const devRef = db.collection("devices").doc(deviceId);
  const devDoc = await devRef.get();
  if (!devDoc.exists || devDoc.data()?.revoked === true) {
    return NextResponse.json({ error: "Unknown or revoked device" }, { status: 403 });
  }

  const secretHex = devDoc.data()?.secretHex as string;
  if (!verifyHmacHex(secretHex, rawBody, sig)) {
    return NextResponse.json({ error: "Invalid device signature" }, { status: 401 });
  }

  const nowMs = Date.now();
  const ownerUid = (devDoc.data()?.ownerUid as string) ?? "";
  const safeMotion = MOTION_STATES.includes(String(motionState)) ? String(motionState) : "UNKNOWN";

  await devRef.set(
    {
      online: true,
      lastBatteryPct: Number(batteryPct ?? 0),
      charging: Boolean(charging),
      motionState: safeMotion,
      sosActive: Boolean(isSos),
      activeEventId: Number(eventId ?? 0),
      lastSeenMs: nowMs,
      gpsValid: Boolean(gpsValid),
      ...(gpsValid && typeof lat === "number" && typeof lng === "number"
        ? {
            lastLocation: {
              lat,
              lng,
              accuracyM: Number(accuracyM ?? 999),
              speedMps: Number(speedMps ?? 0),
              timestampMs: nowMs,
              source: "device",
            },
          }
        : {}),
    },
    { merge: true }
  );

  if (gpsValid && typeof lat === "number" && typeof lng === "number") {
    await db.collection("location_history").add({
      deviceId,
      eventId: eventId ? `${deviceId}_${eventId}` : null,
      lat,
      lng,
      accuracyM: Number(accuracyM ?? 999),
      speedMps: Number(speedMps ?? 0),
      source: "device",
      motionState: safeMotion,
      recordedAtMs: nowMs,
    });
  }

  if (isSos && eventId) {
    const docId = `${deviceId}_${eventId}`;
    const eventRef = db.collection("emergency_events").doc(docId);
    const created = await db.runTransaction(async (tx) => {
      const snap = await tx.get(eventRef);
      if (snap.exists) {
        tx.update(eventRef, {
          motionTimeline: admin.firestore.FieldValue.arrayUnion({
            state: safeMotion,
            accelMagG: 0,
            gyroMagDps: 0,
            timestampMs: nowMs,
          }),
        });
        return false;
      }
      tx.set(eventRef, {
        eventId: docId,
        deviceId,
        wearerUid: ownerUid,
        status: "active",
        triggeredAtMs: nowMs,
        initialLocation: gpsValid
          ? { lat, lng, accuracyM, speedMps, timestampMs: nowMs, source: "device" }
          : null,
        motionTimeline: [{ state: safeMotion, accelMagG: 0, gyroMagDps: 0, timestampMs: nowMs }],
        relayCount: 0,
      });
      return true;
    });

    if (created) {
      await db.collection("audit_logs").add({
        actorUid: `device:${deviceId}`,
        action: "SOS_TRIGGERED",
        targetId: docId,
        metadata: { via: "wifi" },
        timestampMs: nowMs,
      });
    }
  }

  return NextResponse.json({ ok: true });
}
