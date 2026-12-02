import * as admin from "firebase-admin";
import { onRequest, onCall, HttpsError } from "firebase-functions/v2/https";
import { verifyBleAdvPacket, verifyHmacHex } from "./security/hmac";
import type { MotionState } from "./models/types";

admin.initializeApp();
const db = admin.firestore();
const rtdb = admin.database();

const MOTION_STATES: MotionState[] = [
  "STATIONARY",
  "NORMAL_MOVEMENT",
  "RAPID_MOVEMENT",
  "HIGH_IMPACT",
  "UNKNOWN",
];

async function writeAuditLog(
  actorUid: string,
  action: string,
  targetId: string,
  metadata: Record<string, unknown> = {}
) {
  await db.collection("audit_logs").add({
    actorUid,
    action,
    targetId,
    metadata,
    timestampMs: Date.now(),
  });
}

async function notifyGuardiansAndAdmins(
  deviceId: string,
  wearerUid: string,
  title: string,
  body: string
) {
  const relSnap = await db
    .collection("guardian_relationships")
    .where("deviceId", "==", deviceId)
    .where("status", "==", "active")
    .get();

  const uids = new Set<string>([wearerUid]);
  relSnap.forEach((doc) => {
    const gUid = doc.data().guardianUid as string | undefined;
    if (gUid) uids.add(gUid);
  });

  const adminSnap = await db
    .collection("users")
    .where("roles", "array-contains", "ADMIN")
    .get();
  adminSnap.forEach((doc) => uids.add(doc.id));

  const tokens: string[] = [];
  for (const uid of uids) {
    const userDoc = await db.collection("users").doc(uid).get();
    const list = (userDoc.data()?.fcmTokens as string[] | undefined) ?? [];
    tokens.push(...list);
  }
  if (tokens.length === 0) return;

  await admin.messaging().sendEachForMulticast({
    tokens: [...new Set(tokens)],
    notification: { title, body },
    data: { deviceId, type: "SOS" },
    android: { priority: "high" },
  });
}

export const health = onRequest((_req, res) => {
  res.status(200).json({ ok: true, ts: Date.now() });
});

export const ingestDeviceEvent = onRequest(async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).send("Method Not Allowed");
    return;
  }
  const sig = req.header("X-Disha-Signature") ?? "";
  const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
  const { deviceId, eventId, isSos, batteryPct, charging, motionState, gpsValid, lat, lng, speedMps, accuracyM } =
    req.body ?? {};

  if (typeof deviceId !== "string" || !deviceId) {
    res.status(400).json({ error: "Missing deviceId" });
    return;
  }

  const devDoc = await db.collection("devices").doc(deviceId).get();
  if (!devDoc.exists || devDoc.data()?.revoked === true) {
    res.status(403).json({ error: "Unknown or revoked device" });
    return;
  }

  const secretHex = devDoc.data()?.secretHex as string;
  if (!verifyHmacHex(secretHex, rawBody, sig)) {
    res.status(401).json({ error: "Invalid device signature" });
    return;
  }

  const nowMs = Date.now();
  const ownerUid = devDoc.data()?.ownerUid as string;

  await rtdb.ref(`device_status/${deviceId}`).set({
    online: true,
    batteryPct: Number(batteryPct ?? 0),
    charging: Boolean(charging),
    motionState: MOTION_STATES.includes(motionState) ? motionState : "UNKNOWN",
    sosActive: Boolean(isSos),
    activeEventId: Number(eventId ?? 0),
    lastSeenMs: nowMs,
    gpsValid: Boolean(gpsValid),
  });

  if (gpsValid && typeof lat === "number" && typeof lng === "number") {
    const locPoint = {
      lat,
      lng,
      accuracyM: Number(accuracyM ?? 999),
      speedMps: Number(speedMps ?? 0),
      timestampMs: nowMs,
      source: "device" as const,
    };
    await rtdb.ref(`live_locations/${deviceId}`).set(locPoint);
    await db.collection("location_history").add({
      deviceId,
      eventId: eventId ? `${deviceId}_${eventId}` : null,
      ...locPoint,
      motionState: motionState ?? "UNKNOWN",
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
            state: motionState ?? "UNKNOWN",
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
        initialLocation: gpsValid ? { lat, lng, accuracyM, speedMps, timestampMs: nowMs, source: "device" } : null,
        motionTimeline: [{ state: motionState ?? "UNKNOWN", accelMagG: 0, gyroMagDps: 0, timestampMs: nowMs }],
        relayCount: 0,
      });
      return true;
    });

    if (created) {
      await notifyGuardiansAndAdmins(deviceId, ownerUid, "SOS Alert", `Wearable ${deviceId} triggered an SOS.`);
      await writeAuditLog(`device:${deviceId}`, "SOS_TRIGGERED", docId, { via: "wifi" });
    }
  }

  res.status(200).json({ ok: true });
});

export const ingestRelayReport = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Sign in required");
  const observerUid = req.auth.uid;
  const { deviceId, blePayloadBase64, observerLat, observerLng, observerAccuracyM, deviceLat, deviceLng, detectedAtMs } =
    req.data ?? {};

  if (typeof deviceId !== "string" || typeof blePayloadBase64 !== "string") {
    throw new HttpsError("invalid-argument", "Missing deviceId or blePayloadBase64");
  }

  const devDoc = await db.collection("devices").doc(deviceId).get();
  if (!devDoc.exists || devDoc.data()?.revoked === true) {
    throw new HttpsError("permission-denied", "Unknown or revoked device");
  }

  const parsed = verifyBleAdvPacket(
    devDoc.data()?.secretHex as string,
    Buffer.from(blePayloadBase64, "base64")
  );
  if (!parsed || !parsed.sosActive || parsed.eventId === 0) {
    throw new HttpsError("permission-denied", "Invalid or non-SOS BLE packet");
  }

  const nowMs = Date.now();
  const eventDocId = `${deviceId}_${parsed.eventId}`;
  const reportId = `${eventDocId}_${observerUid}`;
  const ownerUid = devDoc.data()?.ownerUid as string;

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
      motionTimeline: [{ state: MOTION_STATES[parsed.motionCode] ?? "UNKNOWN", accelMagG: 0, gyroMagDps: 0, timestampMs: nowMs }],
      relayCount: 1,
    });
    return true;
  });

  if (created) {
    await notifyGuardiansAndAdmins(deviceId, ownerUid, "SOS Alert (BLE Relay)", `Nearby relay detected SOS from ${deviceId}.`);
    await writeAuditLog(observerUid, "SOS_RELAYED", eventDocId, { deviceId });
  }

  return { ok: true, eventId: eventDocId };
});

export const acceptGuardianInvite = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Sign in required");
  const { inviteCode } = req.data ?? {};
  if (typeof inviteCode !== "string" || !inviteCode) {
    throw new HttpsError("invalid-argument", "Missing inviteCode");
  }

  const snap = await db
    .collection("guardian_relationships")
    .where("inviteCode", "==", inviteCode)
    .where("status", "==", "pending")
    .limit(1)
    .get();
  if (snap.empty) throw new HttpsError("not-found", "Invalid or used invite");

  const doc = snap.docs[0];
  const deviceId = doc.data().deviceId as string;
  const detId = `${deviceId}_${req.auth.uid}`;

  await db.collection("guardian_relationships").doc(detId).set({
    ...doc.data(),
    relationshipId: detId,
    guardianUid: req.auth.uid,
    status: "active",
  });
  if (doc.id !== detId) await doc.ref.delete();
  await rtdb.ref(`acl/${deviceId}/${req.auth.uid}`).set(true);
  await writeAuditLog(req.auth.uid, "GUARDIAN_ACCEPTED", detId);
  return { ok: true, deviceId };
});
