#include "offline_queue.h"

bool OfflineQueue::push(const SafetyEvent& ev) {
  // Prevent duplicate emergency events with the same non-zero eventId
  if (ev.isSos && ev.eventId != 0) {
    for (size_t i = 0; i < count_; ++i) {
      const size_t idx = (head_ + i) % kCapacity;
      if (buf_[idx].isSos && buf_[idx].eventId == ev.eventId) {
        return false;
      }
    }
  }

  if (count_ == kCapacity) {
    // Drop oldest non-SOS if possible, otherwise overwrite oldest
    head_ = (head_ + 1) % kCapacity;
    count_--;
  }

  buf_[tail_] = ev;
  tail_ = (tail_ + 1) % kCapacity;
  count_++;
  return true;
}

bool OfflineQueue::peek(SafetyEvent& out) const {
  if (count_ == 0) return false;
  out = buf_[head_];
  return true;
}

bool OfflineQueue::pop() {
  if (count_ == 0) return false;
  head_ = (head_ + 1) % kCapacity;
  count_--;
  return true;
}
