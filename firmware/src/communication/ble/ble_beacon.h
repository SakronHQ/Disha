#pragma once
#include <array>
#include <cstdint>
#include "types.h"

class BleBeacon {
 public:
  void begin(const char* deviceLabel);
  void updateAdvertising(const std::array<uint8_t, 20>& payload, bool sosActive);
  void updateGattEventJson(const char* json);
  bool consumeAckReceived(uint32_t& outEventId);
};
