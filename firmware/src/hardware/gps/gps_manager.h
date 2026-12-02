#pragma once
#include "types.h"

class GpsManager {
 public:
  explicit GpsManager(uint32_t staleTimeoutMs = 15000);

  void updateFromFix(double lat, double lng, float speedMps, float hdop,
                     uint8_t satellites, uint32_t nowMs);
  void tick(uint32_t nowMs);

  const GpsFix& latest() const { return fix_; }

 private:
  uint32_t staleTimeoutMs_;
  GpsFix fix_;
};
