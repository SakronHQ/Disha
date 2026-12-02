#pragma once
#include <cstdint>

class BuzzerDriver {
 public:
  explicit BuzzerDriver(int pin);
  void begin();
  void beepPattern(uint32_t onMs, uint32_t offMs, uint8_t repeats, uint32_t nowMs);
  void setContinuous(bool on);
  void tick(uint32_t nowMs);

 private:
  int pin_;
  bool active_ = false;
  bool continuous_ = false;
  bool pinHigh_ = false;
  uint32_t onMs_ = 0;
  uint32_t offMs_ = 0;
  uint8_t remaining_ = 0;
  uint32_t lastToggleMs_ = 0;
};
