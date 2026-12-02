#pragma once
#include <cstdint>

enum class SosButtonEvent : uint8_t {
  NONE = 0,
  PRESS_STARTED,
  COUNTDOWN_STARTED,
  SOS_ACTIVATED,
  SOS_CANCELLED
};

class SosButton {
 public:
  SosButton(uint32_t debounceMs = 50, uint32_t longPressMs = 3000,
            uint32_t cancelWindowMs = 5000);

  // rawPressed: true when physical button is held down (active LOW mapped to true)
  SosButtonEvent update(bool rawPressed, uint32_t nowMs);
  bool isSosActive() const { return sosActive_; }
  bool isInCancelWindow() const { return inCancelWindow_; }
  void acknowledgeOrResolve();

 private:
  uint32_t debounceMs_;
  uint32_t longPressMs_;
  uint32_t cancelWindowMs_;

  bool lastRaw_ = false;
  bool stablePressed_ = false;
  uint32_t lastBounceMs_ = 0;
  uint32_t pressStartMs_ = 0;
  bool longPressHandled_ = false;

  bool inCancelWindow_ = false;
  uint32_t cancelWindowStartMs_ = 0;
  bool sosActive_ = false;
};
