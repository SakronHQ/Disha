#pragma once
#include <array>
#include <cstddef>
#include <cstdint>
#include "types.h"

namespace dishasec {

void sha256(const uint8_t* data, size_t len, uint8_t out[32]);
void hmacSha256(const uint8_t* key, size_t keyLen,
                const uint8_t* msg, size_t msgLen,
                uint8_t out[32]);

/// Builds the 20-byte Disha BLE v1 Manufacturer Specific Data payload.
std::array<uint8_t, 20> buildBleAdvPayload(
    const uint8_t deviceSecret[32],
    uint32_t windowIndex,
    bool sosActive,
    bool gpsValid,
    bool lowBattery,
    MotionState motion,
    uint32_t eventId,
    uint32_t bootUptimeS);

}  // namespace dishasec
