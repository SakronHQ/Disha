#include "motion_classifier.h"
#include <cmath>

void MotionClassifier::setOffsets(float axOff, float ayOff, float azOff) {
  axOff_ = axOff;
  ayOff_ = ayOff;
  azOff_ = azOff;
}

MotionSample MotionClassifier::update(float axG, float ayG, float azG,
                                      float gxDps, float gyDps, float gzDps,
                                      uint32_t nowMs) {
  const float ax = axG - axOff_;
  const float ay = ayG - ayOff_;
  const float az = azG - azOff_;
  const float rawMag = std::sqrt(ax * ax + ay * ay + az * az);
  const float gyroMag = std::sqrt(gxDps * gxDps + gyDps * gyDps + gzDps * gzDps);

  // Low-pass EMA to reject high-frequency vibration noise
  if (!initialized_) {
    filteredAccelG_ = rawMag;
    initialized_ = true;
  } else {
    filteredAccelG_ = 0.35f * rawMag + 0.65f * filteredAccelG_;
  }

  const float dynAccel = std::fabs(rawMag - 1.0f);
  const float filtDyn = std::fabs(filteredAccelG_ - 1.0f);

  // Rule-based observational classification (never used to infer assault)
  if (dynAccel >= 1.8f || gyroMag >= 250.0f) {
    currentState_ = MotionState::HIGH_IMPACT;
  } else if (filtDyn >= 0.45f || gyroMag >= 110.0f) {
    currentState_ = MotionState::RAPID_MOVEMENT;
  } else if (filtDyn >= 0.08f || gyroMag >= 15.0f) {
    currentState_ = MotionState::NORMAL_MOVEMENT;
  } else {
    currentState_ = MotionState::STATIONARY;
  }

  MotionSample sample{rawMag, gyroMag, currentState_, nowMs};
  ring_[head_] = sample;
  head_ = (head_ + 1) % IMU_RING_CAPACITY;
  if (count_ < IMU_RING_CAPACITY) count_++;
  return sample;
}

MotionSample MotionClassifier::bufferAt(size_t index) const {
  if (count_ == 0 || index >= count_) return MotionSample{};
  const size_t start = (count_ < IMU_RING_CAPACITY) ? 0 : head_;
  return ring_[(start + index) % IMU_RING_CAPACITY];
}

const char* MotionClassifier::stateName(MotionState s) {
  switch (s) {
    case MotionState::STATIONARY: return "STATIONARY";
    case MotionState::NORMAL_MOVEMENT: return "NORMAL_MOVEMENT";
    case MotionState::RAPID_MOVEMENT: return "RAPID_MOVEMENT";
    case MotionState::HIGH_IMPACT: return "HIGH_IMPACT";
    default: return "UNKNOWN";
  }
}
