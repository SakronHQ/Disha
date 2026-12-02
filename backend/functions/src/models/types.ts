export type UserRole =
  | "DEVICE_USER"
  | "GUARDIAN"
  | "COMMUNITY_RELAY_USER"
  | "ADMIN";

export type MotionState =
  | "STATIONARY"
  | "NORMAL_MOVEMENT"
  | "RAPID_MOVEMENT"
  | "HIGH_IMPACT"
  | "UNKNOWN";

export type EmergencyStatus = "active" | "acknowledged" | "resolved";
export type GuardianRelStatus = "pending" | "active" | "revoked";

export interface SafetyUser {
  uid: string;
  email: string;
  displayName: string;
  roles: UserRole[];
  fcmTokens: string[];
  createdAtMs: number;
}

export interface SafetyDevice {
  deviceId: string;
  ownerUid: string;
  name: string;
  secretHex: string; // HMAC-SHA256 shared secret (server-only, never sent to guardians/relays)
  revoked: boolean;
  firmwareVersion: string;
  lastBatteryPct: number;
  createdAtMs: number;
}

export interface GuardianRelationship {
  relationshipId: string;
  deviceId: string;
  wearerUid: string;
  guardianUid: string | null;
  status: GuardianRelStatus;
  inviteCode: string;
  createdAtMs: number;
}

export interface LocationPoint {
  lat: number;
  lng: number;
  accuracyM: number;
  speedMps: number;
  timestampMs: number;
  source: "device" | "relay";
  observerAccuracyM?: number;
}

export interface MotionObservation {
  state: MotionState;
  accelMagG: number;
  gyroMagDps: number;
  timestampMs: number;
}

export interface EmergencyEvent {
  eventId: string; // deterministic: `${deviceId}_${eventId32}`
  deviceId: string;
  wearerUid: string;
  status: EmergencyStatus;
  triggeredAtMs: number;
  ackByUid?: string;
  ackAtMs?: number;
  assignedResponder?: string;
  resolvedByUid?: string;
  resolvedAtMs?: number;
  initialLocation: LocationPoint | null;
  motionTimeline: MotionObservation[];
  relayCount: number;
}

export interface RelayReport {
  reportId: string; // deterministic: `${eventId}_${observerUid}`
  eventId: string;
  deviceId: string;
  observerUid: string;
  observerLat: number;
  observerLng: number;
  observerAccuracyM: number;
  deviceLat?: number;
  deviceLng?: number;
  detectedAtMs: number;
  ingestedAtMs: number;
}

export interface DeviceStatusRtdb {
  online: boolean;
  batteryPct: number;
  charging: boolean;
  motionState: MotionState;
  sosActive: boolean;
  activeEventId: number;
  lastSeenMs: number;
  gpsValid: boolean;
}
