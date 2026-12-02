#pragma once
#include <cstddef>
#include <cstdint>
#include "wifi_backoff.h"

struct TrustedWifiAp {
  const char* ssid;
  const char* password;
};

class WifiManager {
 public:
  WifiManager(const char* healthUrl, const char* ingestUrl);
  void setTrustedNetworks(const TrustedWifiAp* aps, size_t count);
  void tick(uint32_t nowMs);
  bool isInternetAvailable() const { return internetOk_; }
  bool postJsonSigned(const char* jsonBody, const char* signatureHex);

 private:
  const char* healthUrl_;
  const char* ingestUrl_;
  const TrustedWifiAp* aps_ = nullptr;
  size_t apCount_ = 0;
  WifiBackoff backoff_;
  bool internetOk_ = false;
  uint32_t lastHealthCheckMs_ = 0;

  bool verifyInternet();
};
