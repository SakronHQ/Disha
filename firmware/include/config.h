#pragma once
#include <cstddef>
#include <cstdint>

// ============================================================================
// Disha Firmware Configuration — ESP32-S3-DevKitC-1 (N8R2 / N16R8)
// ============================================================================

// --- Locked GPIO Pinout ---
constexpr int PIN_GPS_TX = 17;      // ESP TX -> NEO-6M RX
constexpr int PIN_GPS_RX = 18;      // ESP RX <- NEO-6M TX
constexpr int PIN_I2C_SDA = 8;      // MPU6050 SDA
constexpr int PIN_I2C_SCL = 9;      // MPU6050 SCL
constexpr int PIN_MPU_INT = 10;     // Optional MPU6050 INT
constexpr int PIN_SOS_BTN = 4;      // Active LOW, INPUT_PULLUP
constexpr int PIN_BUZZER = 5;       // NPN base via 1k resistor
constexpr int PIN_VBAT_ADC = 1;     // ADC1_CH0 (100k / 100k divider)
constexpr int PIN_CHG_STAT = 7;     // Optional TP4056 CHRG (active LOW)

// --- Calibration Knobs ---
// ponytail: hardware varies per resistor tolerance; calibrate with multimeter
constexpr float ADC_DIVIDER_RATIO = 2.0f;
constexpr float ADC_CALIBRATION_FACTOR = 1.0f;
constexpr int LOW_BATTERY_PCT = 20;
constexpr int CRITICAL_BATTERY_PCT = 10;

// --- Timing & Adaptive Intervals (ms) ---
constexpr unsigned long GPS_BAUD = 9600;
constexpr unsigned long GPS_STALE_MS = 15000;
constexpr unsigned long SOS_DEBOUNCE_MS = 50;
constexpr unsigned long SOS_LONG_PRESS_MS = 3000;
constexpr unsigned long SOS_CANCEL_WINDOW_MS = 5000;

constexpr unsigned long INTERVAL_STATIONARY_MS = 45000;
constexpr unsigned long INTERVAL_MOVING_MS = 7000;
constexpr unsigned long INTERVAL_SOS_MS = 2000;

constexpr unsigned long IMU_SAMPLE_INTERVAL_MS = 200; // 5 Hz rolling buffer
constexpr size_t IMU_RING_CAPACITY = 50;              // 10 seconds pre-SOS

// --- Wi-Fi Backoff ---
constexpr unsigned long WIFI_BACKOFF_MIN_MS = 5000;
constexpr unsigned long WIFI_BACKOFF_MAX_MS = 60000;

// --- BLE Protocol v1 ---
constexpr uint8_t BLE_PROTO_VERSION = 0x01;
constexpr uint16_t BLE_COMPANY_ID = 0xFFFF;
constexpr const char* BLE_SERVICE_UUID = "7D2A0001-8F3B-4C9A-B1E2-00000000D15A";
constexpr const char* BLE_CHAR_EVENT_UUID = "7D2A0002-8F3B-4C9A-B1E2-00000000D15A";
constexpr const char* BLE_CHAR_ACK_UUID = "7D2A0003-8F3B-4C9A-B1E2-00000000D15A";
constexpr uint32_t EPHEMERAL_WINDOW_S = 900; // 15-minute rotating ID
