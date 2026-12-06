import { NextRequest, NextResponse } from "next/server";
import * as admin from "firebase-admin";
import { getAdminApp } from "@/lib/firebase-admin";
import { verifyBleAdvPacket } from "@/lib/hmac";

const MOTION_STATES = [
  "STATIONARY",
  "NORMAL_MOVEMENT",
  "RAPID_MOVEMENT",
  "HIGH_IMPACT",
  "UNKNOWN",
];

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization") ?? "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!idToken) {
    return NextResponse.json({ error: "Missing Bearer token" }, { status: 401 });
  }

  const app = getAdminApp();
  let observerUid: string;
  try {
    const decoded = await app.auth().verifyIdToken(idToken);
    observerUid = decoded.uid;
  } catch {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  const { deviceId, blePayloadBase64, observerLat, observerLng, observerAccuracyM, deviceLat, deviceLng, detectedAtMs } =
    await req.json();

  if (typeof deviceId !== "string" || typeof blePayloadBase64 !== "string") {
    return NextResponse.json({ error: "Missing deviceId or blePayloadBase64" }, { status: 400 });
  }

  const db = app.firestore();
  const devDoc = await db.collection("devices").doc(deviceId).get();
  if (!devDoc.exists || devDoc.data()?.revoked === true) {
    return NextResponse.json({ error: "Unknown or revoked device" }, { status: 403 });
  }

  const parsed = verifyBleAdvPacket(
    devDoc.data()?.secretHex as string,
    Buffer.from(blePayloadBase64, "base64")
  );
  if (!parsed || !parsed.sosActive || parsed.eventId === 0) {
    return NextResponse.json({ error: "Invalid or non-SOS BLE packet" }, { status: 403 });
  }

  const nowMs = Date.now();
  const eventDocId = `${deviceId}_${parsed.eventId}`;
  const reportId = `${eventDocId}_${observerUid}`;
  const ownerUid = (devDoc.data()?.ownerUid as string) ?? "";

  await db.collection("relay_reports").doc(reportId).set(
    {
      reportId,
      eventId: eventDocId,
      deviceId,
      observerUid,
      observerLat: Number(observerLat),
      observerLng: Number(observerLng),
      observerAccuracyM: Number(observerAccuracyM ?? 50),
      ...(typeof deviceLat === "number" && typeof deviceLng === "number"
        ? { deviceLat, deviceLng }
        : {}),
      detectedAtMs: Number(detectedAtMs ?? nowMs),
      ingestedAtMs: nowMs,
    },
    { merge: true }
  );

  const eventRef = db.collection("emergency_events").doc(eventDocId);
  const created = await db.runTransaction(async (tx) => {
    const snap = await tx.get(eventRef);
    if (snap.exists) {
      tx.update(eventRef, { relayCount: admin.firestore.FieldValue.increment(1) });
      return false;
    }
    tx.set(eventRef, {
      eventId: eventDocId,
      deviceId,
      wearerUid: ownerUid,
      status: "active",
      triggeredAtMs: Number(detectedAtMs ?? nowMs),
      initialLocation: {
        lat: Number(deviceLat ?? observerLat),
        lng: Number(deviceLng ?? observerLng),
        accuracyM: Number(observerAccuracyM ?? 50),
        speedMps: 0,
        timestampMs: Number(detectedAtMs ?? nowMs),
        source: "relay",
        observerAccuracyM: Number(observerAccuracyM ?? 50),
      },
      motionTimeline: [
        { state: MOTION_STATES[parsed.motionCode] ?? "UNKNOWN", accelMagG: 0, gyroMagDps: 0, timestampMs: nowMs },
      ],
      relayCount: 1,
    });
    return true;
  });

  if (created) {
    await db.collection("audit_logs").add({
      actorUid: observerUid,
      action: "SOS_RELAYED",
      targetId: eventDocId,
      metadata: { deviceId },
      timestampMs: nowMs,
    });
  }

  return NextResponse.json({ ok: true, eventId: eventDocId });
}
