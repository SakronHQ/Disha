# Disha — ESP32-S3 Emergency SOS & Live Monitor

A lightweight, non-blocking **ESP32-S3** personal safety wearable (**GPS + MPU6050 + 1.3" SH1106 OLED + SOS Button + Buzzer**) paired with a zero-config **Next.js + SQLite + Leaflet** Admin Console deployable to **Render** or **Railway**.

---

## 1. Hardware Wiring Diagram (ESP32-S3-DevKitC-1)

```mermaid
flowchart LR
    LIPO["3.7V LiPo"] --> PROT["TP4056 + DW01A"]
    PROT -->|"VBAT"| LDO["3.3V LDO (>=500mA)"]
    PROT -->|"100kΩ / 100kΩ Divider"| ADC["ESP32-S3 GPIO 1"]
    LDO -->|"3.3V + 100µF Cap"| ESP["ESP32-S3-DevKitC-1"]

    GPS["NEO-6M GPS"] <-->|"TX->GPIO18 / RX<-GPIO17"| ESP
    IMU["MPU6050 (0x68)"] <-->|"SDA: GPIO8 / SCL: GPIO9"| ESP
    OLED["1.3in SH1106 OLED (0x3C)"] <-->|"SDA: GPIO8 / SCL: GPIO9"| ESP
    BTN["SOS Button (to GND)"] -->|"GPIO 4 (INPUT_PULLUP)"| ESP
    ESP -->|"GPIO 5 -> 1kΩ -> 2N2222"| BUZ["Active Buzzer"]
```

### Pin-to-Pin Table

| Module | Module Pin | ESP32-S3 Pin | Notes |
|---|---|---|---|
| **NEO-6M GPS** | `TX` / `RX` | `GPIO 18` / `GPIO 17` | UART1, 9600 baud, 3.3V |
| **MPU6050** | `SDA` / `SCL` | `GPIO 8` / `GPIO 9` | I2C `0x68` (shared bus) |
| **1.3" OLED (SH1106)** | `SDA` / `SCL` | `GPIO 8` / `GPIO 9` | I2C `0x3C` (shared bus) |
| **SOS Button** | Pin 1 / Pin 2 | `GPIO 4` / `GND` | Hold 300ms for immediate SOS |
| **Active Buzzer** | `+` / `-` | `3V3` / NPN Collector | `GPIO 5` → `1kΩ` → `2N2222` Base |
| **Battery ADC** | Divider Mid | `GPIO 1` | `VBAT+` → `100kΩ` → `GPIO 1` → `100kΩ` → `GND` |

---

## 2. How It Works (Non-Blocking FreeRTOS Architecture)

- **Core 1 (`loop`)**: Reads `NEO-6M` UART, samples `MPU6050` at 5 Hz, debounces `SOS` button (300ms immediate trigger + buzzer), and refreshes `1.3" SH1106 OLED` at 2 Hz — **never freezes**.
- **Core 0 (`httpWorkerTask`)**: Manages Wi-Fi reconnection and drains the FreeRTOS `httpQueue`, sending plain `HTTPClient` `POST` JSON (`lat`, `lng`, `ax..gz`, `motionState`, `batteryPct`, `isSos`) to `/api/ingest`.
- **Admin Console (`admin/`)**: Stores live device telemetry and incidents in **SQLite** (`node:sqlite`), plots devices on **OpenStreetMap (Leaflet)**, displays live MPU6050 readings, and plays an instant browser **SOS alert sound + notification**.

---

## 3. Run & Deploy

### Firmware (`firmware/`)
1. Set `WIFI_SSID`, `WIFI_PASS`, and `INGEST_URL` in [firmware/src/main.cpp](firmware/src/main.cpp).
2. Test & flash:
   ```powershell
   cd firmware
   pio test -e native
   pio run -e esp32s3 -t upload -t monitor
   ```

### Admin Panel (`admin/`) — Local or Render / Railway
- **Local**:
  ```powershell
  cd admin
  npm install
  npm run dev
  ```
- **Render / Railway (Fixed HTTPS URL, zero laptop setup)**:
  - Root Directory: `admin`
  - Node version: `22+`
  - Build Command: `npm install && npm run build`
  - Start Command: `npm run start`
  - Optional persistent disk: mount at `/data` and set `SQLITE_PATH=/data/disha.db`
