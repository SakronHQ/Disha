#include "sos_button.h"

SosButton::SosButton(uint32_t debounceMs, uint32_t longPressMs,
                     uint32_t cancelWindowMs)
    : debounceMs_(debounceMs),
      longPressMs_(longPressMs),
      cancelWindowMs_(cancelWindowMs) {}

SosButtonEvent SosButton::update(bool rawPressed, uint32_t nowMs) {
  if (rawPressed != lastRaw_) {
    lastRaw_ = rawPressed;
    lastBounceMs_ = nowMs;
  }

  if ((nowMs - lastBounceMs_) >= debounceMs_ && rawPressed != stablePressed_) {
    stablePressed_ = rawPressed;
    if (stablePressed_) {
      pressStartMs_ = nowMs;
      longPressHandled_ = false;
      if (inCancelWindow_) {
        inCancelWindow_ = false;
        longPressHandled_ = true;
        return SosButtonEvent::SOS_CANCELLED;
      }
      return SosButtonEvent::PRESS_STARTED;
    }
  }

  if (stablePressed_ && !longPressHandled_ && !sosActive_ &&
      (nowMs - pressStartMs_) >= longPressMs_) {
    longPressHandled_ = true;
    if (cancelWindowMs_ == 0) {
      sosActive_ = true;
      return SosButtonEvent::SOS_ACTIVATED;
    }
    inCancelWindow_ = true;
    cancelWindowStartMs_ = nowMs;
    return SosButtonEvent::COUNTDOWN_STARTED;
  }

  if (inCancelWindow_ && (nowMs - cancelWindowStartMs_) >= cancelWindowMs_) {
    inCancelWindow_ = false;
    sosActive_ = true;
    return SosButtonEvent::SOS_ACTIVATED;
  }

  return SosButtonEvent::NONE;
}

void SosButton::acknowledgeOrResolve() {
  sosActive_ = false;
  inCancelWindow_ = false;
}
