#pragma once
#include "types.h"

class BatteryMonitor {
 public:
  static BatteryReading fromAdcMillivolts(uint32_t adcMilliVolts,
                                          float dividerRatio,
                                          float calibrationFactor,
                                          bool charging);
  static uint8_t voltageToPercent(float v);
};
