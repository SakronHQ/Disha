# Disha — Personal Safety & Emergency Response Network

A modular, privacy-preserving wearable safety system built on **ESP32-S3-DevKitC-1** (Wi-Fi + BLE), **NEO-6M GPS**, **MPU6050 IMU**, **Flutter** (Wearer / Guardian / Community Relay), **Firebase**, and a **Next.js** Admin Console.

---

## 1. Hardware Connection Diagram (ESP32-S3-DevKitC-1)

```mermaid
flowchart LR
    LIPO["3.7V LiPo Battery"] --> PROT["TP4056 + DW01A Charger/Protection"]
    PROT -->|"VBAT (3.0–4.2V)"| LDO["3.3V LDO (>=500mA: AP2112K / HT7833)"]
    PROT -->|"100kΩ / 100kΩ Divider"| ADC["ESP32-S3 GPIO 1 (VBAT_SENSE)"]
    PROT -->|"CHRG Pin (Active LOW)"| CHG["ESP32-S3 GPIO 7 (CHG_STAT)"]
    LDO -->|"3.3V Rail + 100µF Bulk Cap"| ESP["ESP32-S3-DevKitC-1"]

    GPS["NEO-6M GPS"] <-->|"TX->GPIO18 / RX<-GPIO17 (9600 baud)"| ESP
    IMU["MPU6050 (GY-521)"] <-->|"SDA: GPIO8 / SCL: GPIO9 (I2C 400kHz)"| ESP
    BTN["SOS Push Button (to GND)"] -->|"GPIO 4 (INPUT_PULLUP, Active LOW)"| ESP
    ESP -->|"GPIO 5 -> 1kΩ -> 2N2222 Base"| BUZ["Active Buzzer (3.3V, NPN Driver)"]
```

### Exact Pin-to-Pin Wiring Table

| Module | Module Pin | ESP32-S3-DevKitC-1 Pin | Notes |
|---|---|---|---|
| **Power** | 3.3V LDO `VOUT` | `3V3` | Add `10µF`–`100µF` capacitor across `3V3` & `GND` |
| **Power** | Common Ground | `GND` | Tie LiPo-, TP4056 `OUT-`, LDO, GPS, MPU6050, Button, NPN Emitter |
| **NEO-6M GPS** | `VCC` / `GND` | `3V3` / `GND` | Check breakout supports 3.3V (most NEO-6M work at 3.3V–5V) |
| **NEO-6M GPS** | `TX` | `GPIO 18` (`UART1 RX`) | NMEA 9600 baud |
| **NEO-6M GPS** | `RX` | `GPIO 17` (`UART1 TX`) | 3.3V logic |
| **MPU6050** | `VCC` / `GND` | `3V3` / `GND` | I2C address `0x68` |
| **MPU6050** | `SDA` / `SCL` | `GPIO 8` / `GPIO 9` | 400 kHz I2C |
| **MPU6050** | `INT` (optional) | `GPIO 10` | Motion interrupt |
| **SOS Button** | Pin 1 / Pin 2 | `GPIO 4` / `GND` | Internal pull-up; hold ≥3s to trigger |
| **Active Buzzer** | `+` / `-` | `3V3` / NPN Collector | `GPIO 5` → `1kΩ` → `2N2222`/`BC547` Base, Emitter → `GND` |
| **Battery Sense** | Divider Midpoint | `GPIO 1` (`ADC1_CH0`) | `VBAT+` → `100kΩ` → `GPIO 1` → `100kΩ` → `GND` |
| **Charge Detect** | TP4056 `CHRG` | `GPIO 7` | Optional (`INPUT_PULLUP`, active LOW) |

> **Safety Rule**: Never drive the buzzer directly from a GPIO pin, and calibrate `ADC_CALIBRATION_FACTOR` in [config.h](firmware/include/config.h) with a multimeter.

---

## 2. System Connection & Data Flow Diagram

```mermaid
flowchart TB
    W["Wearable (ESP32-S3)"]
    P["Flutter App (Wearer / Guardian / Community Relay)"]
    CF["Firebase Cloud Functions (HMAC + Dedupe + FCM)"]
    FS["Cloud Firestore (Events, Devices, Guardians, Audit)"]
    RT["Realtime Database (Live Status & Location)"]
    ADM["Next.js Admin Console (Firebase Admin SDK)"]

    W -->|"Path A: Trusted Wi-Fi / Hotspot (HTTPS + HMAC-SHA256)"| CF
    W -.->|"Path B (Offline Fallback): 20-byte BLE v1 Beacon + GATT"| P
    P -->|"Observer GPS + Verified BLE Packet (HTTPS)"| CF
    CF --> FS
    CF --> RT
    CF -->|"Push Alerts (FCM)"| P
    RT -->|"Live Map Stream"| P
    ADM <-->|"Server Session Cookie (admin: true)"| FS
    ADM <--> RT
```

---

## 3. Working Process (End-to-End)

1. **Normal Monitoring**:
   - `NEO-6M` parses NMEA location; `GpsManager` marks any fix older than 15s as stale (`isFresh = false`).
   - `MPU6050` samples at 5 Hz into a 10s rolling ring buffer and classifies `STATIONARY`, `NORMAL_MOVEMENT`, `RAPID_MOVEMENT`, or `HIGH_IMPACT` (observational only).
   - Adaptive upload interval: **45s** stationary, **7s** moving.
2. **SOS Activation**:
   - Holding the SOS button for **3s** starts a **5s** cancel countdown (buzzer beeps). Pressing again cancels; otherwise SOS activates with a unique `eventId`, **2s** telemetry rate, and **100–200ms** BLE emergency advertising.
3. **Wi-Fi Primary Path**:
   - Connects only to pre-configured trusted Wi-Fi/hotspots, verifies real Internet via `GET /health`, and sends HMAC-SHA256 signed JSON to `ingestDeviceEvent`.
   - If offline, events stay in `OfflineQueue` and flush automatically on reconnect (`5s → 60s` exponential backoff).
4. **BLE Community Relay Fallback** *(custom BLE Beacon + GATT, not Bluetooth Mesh)*:
   - Broadcasts a zero-PII **20-byte** packet (version, flags, 15-min rotating `ephemeral_id`, `eventId`, `boot_uptime_s`, 4-byte `auth_tag`).
   - Nearby opted-in Flutter apps verify the beacon, optionally enrich via GATT (5s timeout + `0xAC` ack), attach **observer GPS + accuracy**, and upload via `ingestRelayReport` (or queue locally if offline).
5. **Deduplication, Guardians & Admin**:
   - Cloud Functions deduplicate both Wi-Fi retries and multiple relay reports into one `emergency_events/{deviceId}_{eventId}` doc, notify authorized guardians via FCM, and log every action in `audit_logs`.
   - Guardians track authorized wearers on OpenStreetMap; Admins manage incidents and device revocation via Next.js.

---

## 4. Repository Structure & Commands

| Module | Path | Run / Test Command |
|---|---|---|
| **Docs** | `docs/` | [architecture.md](docs/architecture.md), [hardware-bom-and-wiring.md](docs/hardware-bom-and-wiring.md), [ble-protocol-v1.md](docs/ble-protocol-v1.md), [firebase-schema.md](docs/firebase-schema.md) |
| **Firmware** | `firmware/` | `pio test -e native` (7 unit tests) · `pio run -e esp32s3 -t upload -t monitor` |
| **Backend** | `backend/` | `cd functions && npm test && npm run build` · `npx -y firebase-tools@latest emulators:start --only functions,firestore` |
| **Mobile** | `mobile/` | `flutter pub get && flutter test` · `flutter run` |
| **Admin** | `admin/` | `npm install && npm run dev` (`http://localhost:3000`) |
