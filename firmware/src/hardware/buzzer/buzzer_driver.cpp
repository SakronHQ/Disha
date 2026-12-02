#include "buzzer_driver.h"
#ifdef ARDUINO
#include <Arduino.h>
#endif

BuzzerDriver::BuzzerDriver(int pin) : pin_(pin) {}

void BuzzerDriver::begin() {
#ifdef ARDUINO
  pinMode(pin_, OUTPUT);
  digitalWrite(pin_, LOW);
#endif
}

void BuzzerDriver::beepPattern(uint32_t onMs, uint32_t offMs, uint8_t repeats,
                               uint32_t nowMs) {
  continuous_ = false;
  onMs_ = onMs;
  offMs_ = offMs;
  remaining_ = repeats;
  active_ = repeats > 0;
  pinHigh_ = active_;
  lastToggleMs_ = nowMs;
#ifdef ARDUINO
  digitalWrite(pin_, pinHigh_ ? HIGH : LOW);
#endif
}

void BuzzerDriver::setContinuous(bool on) {
  continuous_ = on;
  active_ = false;
  pinHigh_ = on;
#ifdef ARDUINO
  digitalWrite(pin_, on ? HIGH : LOW);
#endif
}

void BuzzerDriver::tick(uint32_t nowMs) {
  if (continuous_ || !active_) return;
  const uint32_t elapsed = nowMs - lastToggleMs_;
  if (pinHigh_ && elapsed >= onMs_) {
    pinHigh_ = false;
    lastToggleMs_ = nowMs;
#ifdef ARDUINO
    digitalWrite(pin_, LOW);
#endif
    if (remaining_ > 0) remaining_--;
    if (remaining_ == 0) active_ = false;
  } else if (!pinHigh_ && elapsed >= offMs_ && remaining_ > 0) {
    pinHigh_ = true;
    lastToggleMs_ = nowMs;
#ifdef ARDUINO
    digitalWrite(pin_, HIGH);
#endif
  }
}
