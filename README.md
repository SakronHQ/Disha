# Disha — Personal Safety & Emergency Response Network

A modular, privacy-preserving wearable safety system using **ESP32-S3** (Wi-Fi + BLE), **NEO-6M GPS**, **MPU6050 IMU**, **Flutter** (Wearer / Guardian / Community Relay), **Firebase**, and a **Next.js** Admin Dashboard.

## Repository Structure

```
Disha/
├── docs/                  # Architecture, BOM/wiring, BLE v1 spec, Firebase schema
├── firmware/              # PlatformIO C++ firmware for ESP32-S3-DevKitC-1
├── mobile/                # Flutter app (Android & iOS)
├── backend/               # Firebase Security Rules, Cloud Functions (TypeScript)
└── admin/                 # Next.js App Router Admin Dashboard (TypeScript + Tailwind)
```

## Quick Start

See each module's `README.md` for exact build, test, and run commands:
- [docs/architecture.md](docs/architecture.md)
- [docs/hardware-bom-and-wiring.md](docs/hardware-bom-and-wiring.md)
- [docs/ble-protocol-v1.md](docs/ble-protocol-v1.md)
- [docs/firebase-schema.md](docs/firebase-schema.md)
