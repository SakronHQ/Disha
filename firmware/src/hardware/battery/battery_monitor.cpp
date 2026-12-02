#include "battery_monitor.h"
#include "config.h"

uint8_t BatteryMonitor::voltageToPercent(float v) {
  // Piecewise 1S LiPo discharge curve (3.30V=0%, 3.70V=35%, 3.85V=65%, 4.20V=100%)
  if (v <= 3.30f) return 0;
  if (v >= 4.20f) return 100;
  if (v < 3.70f) return static_cast<uint8_t>((v - 3.30f) / 0.40f * 35.0f);
  if (v < 3.85f) return static_cast<uint8_t>(35.0f + (v - 3.70f) / 0.15f * 30.0f);
  return static_cast<uint8_t>(65.0f + (v - 3.85f) / 0.35f * 35.0f);
}

BatteryReading BatteryMonitor::fromAdcMillivolts(uint32_t adcMilliVolts,
                                                 float dividerRatio,
                                                 float calibrationFactor,
                                                 bool charging) {
  const float v = (static_cast<float>(adcMilliVolts) / 1000.0f) *
                  dividerRatio * calibrationFactor;
  const uint8_t pct = voltageToPercent(v);
  return BatteryReading{
      v,
      pct,
      pct <= LOW_BATTERY_PCT,
      pct <= CRITICAL_BATTERY_PCT,
      charging,
  };
}
