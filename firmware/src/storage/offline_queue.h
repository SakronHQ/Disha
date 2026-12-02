#pragma once
#include <array>
#include <cstddef>
#include "types.h"

class OfflineQueue {
 public:
  static constexpr size_t kCapacity = 64;

  bool push(const SafetyEvent& ev);
  bool peek(SafetyEvent& out) const;
  bool pop();
  size_t size() const { return count_; }
  bool empty() const { return count_ == 0; }

 private:
  std::array<SafetyEvent, kCapacity> buf_{};
  size_t head_ = 0;
  size_t tail_ = 0;
  size_t count_ = 0;
};
