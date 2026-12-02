# Hardware BOM, Pinout & Wiring — ESP32-S3-DevKitC-1

> **Board**: `ESP32-S3-DevKitC-1` (`N8R2` / `N16R8`)
> **Alert**: Active 3.3V/5V buzzer via NPN transistor (no vibration motor in v1)
> **Power**: External `TP4056 + DW01A` charger + 500mA+ 3.3V LDO (`AP2112K-3.3` or `HT7833`)

## 1. Bill of Materials (BOM)

| # | Part | Spec | Qty | Purpose |
|---|---|---|---|---|
| 1 | MCU Board | `ESP32-S3-DevKitC-1` (N8R2/N16R8) | 1 | Main controller (Wi-Fi + BLE 5.0) |
| 2 | GPS Module | `u-blox NEO-6M` + ceramic antenna | 1 | GNSS location, speed, HDOP |
| 3 | IMU Sensor | `GY-521` (`MPU6050`) breakout | 1 | 3-axis accel + 3-axis gyro |
| 4 | SOS Button | Momentary tactile push button (NO) | 1 | Long-press SOS trigger |
| 5 | Active Buzzer | 3.3V/5V active piezo buzzer | 1 | Audible SOS & countdown beep |
| 6 | NPN Transistor | `2N2222` or `BC547` + `1kΩ` resistor | 1 | Safe buzzer switching (not direct GPIO) |
| 7 | LiPo Battery | 3.7V 800–1200 mAh 1S (JST-PH 2.0) | 1 | Portable power |
| 8 | Charger + Prot | `TP4056` + `DW01A` USB-C module | 1 | CC/CV charging & over-discharge cutoff |
| 9 | 3.3V LDO | `AP2112K-3.3` or `HT7833` (≥500mA) | 1 | Clean 3.3V rail for Wi-Fi TX peaks |
| 10 | Passive Parts | 2× `100kΩ` (1%) resistors, `100nF` + `10µF` caps | 1 set | Battery ADC divider & decoupling |

## 2. Locked GPIO Pin Mapping

Avoids strapping pins (`0, 3, 45, 46`), USB-JTAG (`19, 20`), and Octal Flash/PSRAM (`26–37`):

| Peripheral | Signal | ESP32-S3 GPIO | Electrical Notes |
|---|---|---|---|
| **NEO-6M GPS** | `UART1 TX` → `GPS RX` | `GPIO 17` | 3.3V logic, 9600 baud |
| **NEO-6M GPS** | `UART1 RX` ← `GPS TX` | `GPIO 18` | 3.3V logic, 9600 baud |
| **MPU6050** | `I2C SDA` | `GPIO 8` | 400 kHz; GY-521 has onboard pull-ups to 3.3V |
| **MPU6050** | `I2C SCL` | `GPIO 9` | 400 kHz |
| **MPU6050** | `INT` (optional) | `GPIO 10` | Active-high motion interrupt |
| **SOS Button** | `BTN_IN` | `GPIO 4` | `INPUT_PULLUP`, switch to `GND` (active LOW) |
| **Active Buzzer** | `BUZ_CTRL` | `GPIO 5` | `GPIO 5` → `1kΩ` → NPN Base; Emitter → `GND`; Buzzer `-` → Collector, `+` → `3.3V` |
| **Battery ADC** | `VBAT_SENSE` | `GPIO 1` | `ADC1_CH0`: `VBAT+` → `100kΩ` → `GPIO 1` → `100kΩ` → `GND` (max 2.1V) |
| **Charge Detect** | `CHG_STAT` | `GPIO 7` | Optional: TP4056 `CHRG` pin (`INPUT_PULLUP`, active LOW) |

## 3. Power Budget & Safety

- **ESP32-S3 Wi-Fi TX Peaks**: ~350–500 mA. Always place `10µF`–`100µF` bulk capacitor across `3.3V` and `GND` near the ESP32-S3.
- **Never** power the buzzer directly from a GPIO pin.
- **Battery Calibration**: Measure actual `VBAT` with a multimeter and update `ADC_CALIBRATION_FACTOR` in `firmware/include/config.h` before trusting percentage readings.

## 4. Physical Hardware Test Checklist

1. Verify `3.3V` rail on LDO output with no MCU attached.
2. Verify `VBAT_SENSE` (`GPIO 1`) reads `~VBAT / 2` before connecting to ESP32-S3.
3. Flash `firmware/` via USB-UART and confirm I2C detects `MPU6050` at `0x68`.
4. Test `NEO-6M` outdoors for valid NMEA `$GPGGA` / `$GPRMC` fix.
5. Test SOS button 3-second long press → buzzer feedback → BLE ADV visible in nRF Connect / Disha app.
