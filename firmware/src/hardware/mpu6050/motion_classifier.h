#pragma once
#include <array>
#include <cstddef>
#include "config.h"
#include "types.h"

class MotionClassifier {
 public:
  void setOffsets(float axOff, float ayOff, float azOff);
  MotionSample update(float axG, float ayG, float azG,
                      float gxDps, float gyDps, float gzDps,
                      uint32_t nowMs);

  MotionState currentState() const { return currentState_; }
  size_t bufferCount() const { return count_; }
  MotionSample bufferAt(size_t index) const;

  static const char* stateName(MotionState s);

 private:
  float axOff_ = 0.0f, ayOff_ = 0.0f, azOff_ = 0.0f;
  float filteredAccelG_ = 1.0f;
  bool initialized_ = false;
  MotionState currentState_ = MotionState::UNKNOWN;

  std::array<MotionSample, IMU_RING_CAPACITY> ring_{};
  size_t head_ = 0;
  size_t count_ = 0;
};
