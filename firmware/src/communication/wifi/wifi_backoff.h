#pragma once
#include <cstdint>

class WifiBackoff {
 public:
  WifiBackoff(uint32_t minMs = 5000, uint32_t maxMs = 60000)
      : minMs_(minMs), maxMs_(maxMs), currentDelayMs_(minMs) {}

  bool shouldAttempt(uint32_t nowMs) const {
    return (nowMs - lastAttemptMs_) >= currentDelayMs_;
  }

  void recordFailure(uint32_t nowMs) {
    lastAttemptMs_ = nowMs;
    uint32_t next = currentDelayMs_ * 2;
    currentDelayMs_ = next > maxMs_ ? maxMs_ : next;
  }

  void recordSuccess() { currentDelayMs_ = minMs_; }
  uint32_t currentDelayMs() const { return currentDelayMs_; }

 private:
  uint32_t minMs_;
  uint32_t maxMs_;
  uint32_t currentDelayMs_;
  uint32_t lastAttemptMs_ = 0;
};
