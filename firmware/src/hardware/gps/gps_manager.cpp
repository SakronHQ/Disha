#include "gps_manager.h"

GpsManager::GpsManager(uint32_t staleTimeoutMs)
    : staleTimeoutMs_(staleTimeoutMs) {}

void GpsManager::updateFromFix(double lat, double lng, float speedMps,
                               float hdop, uint8_t satellites, uint32_t nowMs) {
  fix_.hasFix = true;
  fix_.isFresh = true;
  fix_.lat = lat;
  fix_.lng = lng;
  fix_.speedMps = speedMps < 0.0f ? 0.0f : speedMps;
  // Approximate horizontal accuracy in meters from HDOP (standard ~2.5m UERE)
  fix_.accuracyM = hdop > 0.0f ? hdop * 2.5f : 999.0f;
  fix_.satellites = satellites;
  fix_.fixTimestampMs = nowMs;
}

void GpsManager::tick(uint32_t nowMs) {
  if (!fix_.hasFix) {
    fix_.isFresh = false;
    return;
  }
  fix_.isFresh = (nowMs - fix_.fixTimestampMs) <= staleTimeoutMs_;
}
