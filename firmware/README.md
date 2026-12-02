# Disha Wearable Firmware (ESP32-S3-DevKitC-1)

Modular PlatformIO C++ firmware for the Disha Personal Safety Wearable.

## Build & Test

Run host unit tests (no hardware required):
```powershell
pio test -e native
```

Build ESP32-S3 firmware:
```powershell
pio run -e esp32s3
```

Upload & monitor on connected ESP32-S3-DevKitC-1:
```powershell
pio run -e esp32s3 -t upload -t monitor
```

## Hardware Calibration

Before deploying on hardware, measure your LiPo voltage with a multimeter and adjust `ADC_CALIBRATION_FACTOR` in `include/config.h`.
