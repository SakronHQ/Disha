# BLE Protocol Specification (v1)

Custom **BLE Beacon + Authenticated GATT Exchange** (not Bluetooth Mesh).

## 1. UUIDs

- **Service UUID**: `7D2A0001-8F3B-4C9A-B1E2-00000000D15A`
- **Event Characteristic (Read / Notify)**: `7D2A0002-8F3B-4C9A-B1E2-00000000D15A`
- **Control / Ack Characteristic (Write)**: `7D2A0003-8F3B-4C9A-B1E2-00000000D15A`

## 2. Public Advertisement Format (20 Bytes)

Sent in **Manufacturer Specific Data** (Company ID `0xFFFF`, little-endian integers):

| Offset | Size | Field | Description |
|---|---|---|---|
| `0` | 1B | `version` | `0x01` |
| `1` | 1B | `flags` | `bit0`: SOS_ACTIVE, `bit1`: GPS_VALID, `bit2`: LOW_BAT, `bits3..5`: MOTION_STATE (0..4) |
| `2` | 6B | `ephemeral_id` | `HMAC-SHA256(device_secret, "ID" || window_u32)[0..5]` |
| `8` | 4B | `event_id` | 32-bit SOS event ID (`0` when idle) |
| `12` | 4B | `boot_uptime_s` | Seconds since boot (freshness / replay check) |
| `16` | 4B | `auth_tag` | `HMAC-SHA256(device_secret, payload[0..15])[0..3]` |

- **Zero PII**: No user name, phone number, static owner ID, or GPS coordinates are broadcast in public ADV packets.
- **Advertising Interval**: `100–200 ms` during active SOS; `1000–2000 ms` (or off) in normal mode.

## 3. Authenticated GATT Exchange

When an authorized Wearer or Community Relay connects (timeout `5000 ms`, max `2` retries):
1. **Read `7D2A0002`**: Returns JSON/compact struct with `deviceIdHash`, `lat`, `lng`, `gpsAgeS`, `accuracyM`, `batPct`, `motionState`, `eventId`, `hmac`.
2. **Write `7D2A0003`**: Observer writes `[0xAC, eventId_u32]` to acknowledge receipt so the wearable can log/chirp relay pickup.
3. **Fallback**: If GATT fails or times out, the observer **still** uploads the 20-byte ADV packet + its own observer GPS location to Firebase.
