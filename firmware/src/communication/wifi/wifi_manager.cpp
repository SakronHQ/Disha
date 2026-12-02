#include "wifi_manager.h"
#include "config.h"

#ifdef ARDUINO
#include <WiFi.h>
#include <HTTPClient.h>

WifiManager::WifiManager(const char* healthUrl, const char* ingestUrl)
    : healthUrl_(healthUrl),
      ingestUrl_(ingestUrl),
      backoff_(WIFI_BACKOFF_MIN_MS, WIFI_BACKOFF_MAX_MS) {}

void WifiManager::setTrustedNetworks(const TrustedWifiAp* aps, size_t count) {
  aps_ = aps;
  apCount_ = count;
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(false);
}

bool WifiManager::verifyInternet() {
  if (WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  http.setTimeout(4000);
  if (!http.begin(healthUrl_)) return false;
  const int code = http.GET();
  http.end();
  return code >= 200 && code < 300;
}

void WifiManager::tick(uint32_t nowMs) {
  if (WiFi.status() != WL_CONNECTED) {
    internetOk_ = false;
    if (apCount_ > 0 && backoff_.shouldAttempt(nowMs)) {
      static size_t idx = 0;
      const auto& ap = aps_[idx % apCount_];
      idx++;
      WiFi.begin(ap.ssid, ap.password);
      backoff_.recordFailure(nowMs);
    }
    return;
  }

  if ((nowMs - lastHealthCheckMs_) >= 30000 || !internetOk_) {
    lastHealthCheckMs_ = nowMs;
    internetOk_ = verifyInternet();
    if (internetOk_) {
      backoff_.recordSuccess();
    }
  }
}

bool WifiManager::postJsonSigned(const char* jsonBody, const char* signatureHex) {
  if (!internetOk_) return false;
  HTTPClient http;
  http.setTimeout(5000);
  if (!http.begin(ingestUrl_)) return false;
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Disha-Signature", signatureHex);
  const int code = http.POST(jsonBody);
  http.end();
  return code >= 200 && code < 300;
}
#else
WifiManager::WifiManager(const char* healthUrl, const char* ingestUrl)
    : healthUrl_(healthUrl), ingestUrl_(ingestUrl) {}
void WifiManager::setTrustedNetworks(const TrustedWifiAp*, size_t) {}
void WifiManager::tick(uint32_t) {}
bool WifiManager::verifyInternet() { return false; }
bool WifiManager::postJsonSigned(const char*, const char*) { return false; }
#endif
