# Firebase Database & Security Schema

## 1. Realtime Database (High-Frequency Live State)

- `device_status/{deviceId}`:
  `online`, `batteryPct`, `charging`, `motionState`, `sosActive`, `activeEventId`, `lastSeenMs`, `gpsValid`
- `live_locations/{deviceId}`:
  `lat`, `lng`, `accuracyM`, `speedMps`, `timestampMs`, `source` (`"device"` | `"relay"`), `observerAccuracyM` (optional)

## 2. Cloud Firestore (Durable Records)

| Collection | Key | Purpose |
|---|---|---|
| `users/{uid}` | Firebase Auth UID | Profile, `roles[]` (`DEVICE_USER`, `GUARDIAN`, `COMMUNITY_RELAY_USER`, `ADMIN`), `fcmTokens[]` |
| `devices/{deviceId}` | Provisioned ID | `ownerUid`, `name`, `secretHash` (HMAC key), `revoked`, `firmwareVersion`, `lastBatteryPct` |
| `guardian_relationships/{relId}` | Auto / Deterministic | `deviceId`, `wearerUid`, `guardianUid`, `status` (`pending`\|`active`\|`revoked`), `inviteCode` |
| `emergency_events/{eventId}` | `{deviceId}_{eventId32}` | Deduplicated SOS incident: `status` (`active`\|`acknowledged`\|`resolved`), `triggeredAt`, `initialLocation`, `motionTimeline[]`, `relayCount` |
| `location_history/{recordId}` | Auto ID | Authorized historical points (`deviceId`, `eventId?`, `lat`, `lng`, `accuracyM`, `motionState`, `recordedAt`) |
| `relay_reports/{reportId}` | `{eventId}_{observerUid}` | Deduplicated observer detection (`observerLat`, `observerLng`, `observerAccuracyM`, `deviceLat?`, `deviceLng?`, `detectedAt`) |
| `community_relay_settings/{uid}` | Auth UID | Explicit `optedIn`, `backgroundScanEnabled`, `updatedAt` |
| `audit_logs/{logId}` | Auto ID | Server-written audit trail for SOS, acks, revocations, admin actions |

## 3. Security Rules Summary

- **No public writes**: All writes require Firebase Auth or Cloud Function HMAC verification.
- **Guardian Access**: Read access to `devices`, `live_locations`, `emergency_events`, and `location_history` requires `ownerUid == uid` OR an `active` `guardian_relationships` record (or `admin == true` custom claim).
- **Relay Isolation**: `COMMUNITY_RELAY_USER` can only submit reports via the `ingestRelayReport` Cloud Function; they cannot read any wearer's `devices`, `location_history`, or `emergency_events`.
