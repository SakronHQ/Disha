#pragma once
#include <cstdint>

enum class MotionState : uint8_t {
  STATIONARY = 0,
  NORMAL_MOVEMENT = 1,
  RAPID_MOVEMENT = 2,
  HIGH_IMPACT = 3,
  UNKNOWN = 4
};

struct GpsFix {
  bool hasFix = false;
  bool isFresh = false;
  double lat = 0.0;
  double lng = 0.0;
  float speedMps = 0.0f;
  float accuracyM = 999.0f;
  uint8_t satellites = 0;
  uint32_t fixTimestampMs = 0;
};

struct MotionSample {
  float accelMagG = 1.0f;
  float gyroMagDps = 0.0f;
  MotionState state = MotionState::UNKNOWN;
  uint32_t timestampMs = 0;
};

struct BatteryReading {
  float voltageV = 0.0f;
  uint8_t percent = 0;
  bool low = false;
  bool critical = false;
  bool charging = false;
};

struct SafetyEvent {
  uint32_t eventId = 0;
  uint32_t timestampMs = 0;
  bool isSos = false;
  GpsFix gps;
  MotionState motion = MotionState::UNKNOWN;
  uint8_t batteryPct = 0;
};
