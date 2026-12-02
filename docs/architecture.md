# System Architecture — Disha Personal Safety Network

## 1. Overview

Disha connects a wearable **ESP32-S3** device to guardians and an admin console through two transport paths:
1. **Primary (Direct Wi-Fi)**: Trusted home/hotspot Wi-Fi → HTTPS `POST` (HMAC-SHA256 authenticated) to Firebase Cloud Functions.
2. **Fallback (Custom BLE Relay)**: When Wi-Fi/Internet is unavailable, the wearable broadcasts a privacy-preserving 20-byte BLE emergency beacon. Nearby smartphones running the Flutter app (Wearer or opted-in Community Relay) verify the beacon, attach their own observer GPS + accuracy + timestamp, and relay to Firebase (or queue locally if offline).

> **Important**: This is a custom BLE Beacon + Smartphone Relay system, **not** Bluetooth Mesh, Google Find Hub, or Apple Find My.

## 2. Wi-Fi & Offline Resilience Policy

- **Trusted Networks Only**: Up to 3 SSID/PSK pairs stored in ESP32 NVS (`Preferences`). Never auto-joins open or captive-portal Wi-Fi.
- **Internet Check**: `WL_CONNECTED` alone is insufficient; firmware performs an HTTPS `GET /health` check against Cloud Functions before marking Internet `ONLINE`.
- **Backoff**: Reconnect attempts back off exponentially (`5s → 10s → 20s → 40s → 60s` cap).
- **Offline Ring Buffer**: Events and location points queue in `LittleFS` with original timestamps and `event_id` so server ingestion deduplicates retries cleanly.

## 3. Adaptive Location & Motion Policy

| Mode | Target Interval | Notes |
|---|---|---|
| Normal Stationary | 30–60 s | Conserves LiPo battery |
| Normal Movement | 5–10 s | Triggered by MPU6050 movement |
| SOS Active | 1–3 s | High-duty BLE ADV (100–200 ms) + Wi-Fi |

- **Stale GPS Guard**: Last known valid fix is always tagged with `gpsAgeMs` and `gpsValid`; stale fixes are never presented as live.
- **Motion States**: `STATIONARY`, `NORMAL_MOVEMENT`, `RAPID_MOVEMENT`, `HIGH_IMPACT`, `UNKNOWN`. Observational only — never auto-dispatches authorities or replaces manual SOS long-press.

## 4. Known Technical Limitations

1. **Relay Coverage**: Requires at least one app user within BLE range (~10–50 m) with current or eventual Internet access.
2. **Mobile OS Background Limits**: Android requires a persistent foreground service notification for reliable background BLE scanning; iOS restricts background scanning when locked/terminated; force-stopping the app halts scanning on both OSes.
3. **GPS Cold Start**: `NEO-6M` TTFF is ~30–60 s outdoors and loses fix indoors.
4. **Motion Classification**: Rule-based IMU thresholds cannot distinguish a hard drop from an assault.
