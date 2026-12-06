#include <Arduino.h>
#include <ArduinoJson.h>
#include <HardwareSerial.h>
#include <TinyGPSPlus.h>
#include <Wire.h>

#include "config.h"
#include "types.h"
#include "hardware/gps/gps_manager.h"
#include "hardware/mpu6050/motion_classifier.h"
#include "hardware/sos_button/sos_button.h"
#include "hardware/buzzer/buzzer_driver.h"
#include "hardware/battery/battery_monitor.h"
#include "security/hmac_auth.h"
#include "storage/offline_queue.h"
#include "communication/wifi/wifi_manager.h"
#include "communication/ble/ble_beacon.h"

namespace {
// ponytail: provision per-device ID & 32-byte secret via NVS/BLE pairing before deployment
constexpr const char* DEVICE_ID = "disha-dev-001";
const uint8_t DEVICE_SECRET[32] = {
    0x44, 0x49, 0x53, 0x48, 0x41, 0x5F, 0x44, 0x45,
    0x56, 0x5F, 0x53, 0x45, 0x43, 0x52, 0x45, 0x54,
    0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37,
    0x38, 0x39, 0x41, 0x42, 0x43, 0x44, 0x45, 0x46};

// ponytail: configure via NVS Preferences in production; defaults for initial bench bring-up
const TrustedWifiAp TRUSTED_APS[] = {
    {"Disha-Hotspot", "change-me-hotspot"},
};
// ponytail: deployed Vercel domain
constexpr const char* HEALTH_URL = "https://adminpanel-gamma-ten.vercel.app/api/health";
constexpr const char* INGEST_URL = "https://adminpanel-gamma-ten.vercel.app/api/ingest-device";

HardwareSerial gpsSerial(1);
TinyGPSPlus tinyGps;
GpsManager gpsMgr(GPS_STALE_MS);
MotionClassifier motion;
SosButton sosBtn(SOS_DEBOUNCE_MS, SOS_LONG_PRESS_MS, SOS_CANCEL_WINDOW_MS);
BuzzerDriver buzzer(PIN_BUZZER);
OfflineQueue offlineQueue;
WifiManager wifiMgr(HEALTH_URL, INGEST_URL);
BleBeacon bleBeacon;

bool mpuAvailable = false;
uint32_t currentEventId = 0;
uint32_t lastImuMs = 0;
uint32_t lastReportMs = 0;
uint32_t lastBleRefreshMs = 0;

bool readMpu6050(float& axG, float& ayG, float& azG,
                 float& gxDps, float& gyDps, float& gzDps) {
  if (!mpuAvailable) return false;
  Wire.beginTransmission(0x68);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(0x68, 14, true) != 14) return false;

  auto rd16 = []() -> int16_t {
    return static_cast<int16_t>((Wire.read() << 8) | Wire.read());
  };
  axG = rd16() / 16384.0f;
  ayG = rd16() / 16384.0f;
  azG = rd16() / 16384.0f;
  (void)rd16(); // temp
  gxDps = rd16() / 131.0f;
  gyDps = rd16() / 131.0f;
  gzDps = rd16() / 131.0f;
  return true;
}

void buildAndSendEvent(const SafetyEvent& ev, const BatteryReading& bat) {
  JsonDocument doc;
  doc["deviceId"] = DEVICE_ID;
  doc["eventId"] = ev.eventId;
  doc["isSos"] = ev.isSos;
  doc["uptimeMs"] = ev.timestampMs;
  doc["batteryPct"] = bat.percent;
  doc["charging"] = bat.charging;
  doc["motionState"] = MotionClassifier::stateName(ev.motion);
  doc["gpsValid"] = ev.gps.isFresh;
  if (ev.gps.hasFix) {
    doc["lat"] = ev.gps.lat;
    doc["lng"] = ev.gps.lng;
    doc["speedMps"] = ev.gps.speedMps;
    doc["accuracyM"] = ev.gps.accuracyM;
    doc["gpsAgeMs"] = ev.timestampMs - ev.gps.fixTimestampMs;
  }

  String body;
  serializeJson(doc, body);
  bleBeacon.updateGattEventJson(body.c_str());

  uint8_t sig[32];
  dishasec::hmacSha256(DEVICE_SECRET, 32,
                       reinterpret_cast<const uint8_t*>(body.c_str()),
                       body.length(), sig);
  char sigHex[65];
  for (int i = 0; i < 32; ++i) snprintf(&sigHex[i * 2], 3, "%02x", sig[i]);

  if (!wifiMgr.postJsonSigned(body.c_str(), sigHex)) {
    offlineQueue.push(ev);
  }
}

void refreshBle(const BatteryReading& bat, uint32_t nowMs) {
  const uint32_t windowIdx = (nowMs / 1000) / EPHEMERAL_WINDOW_S;
  const auto payload = dishasec::buildBleAdvPayload(
      DEVICE_SECRET, windowIdx, sosBtn.isSosActive(),
      gpsMgr.latest().isFresh, bat.low, motion.currentState(),
      currentEventId, nowMs / 1000);
  bleBeacon.updateAdvertising(payload, sosBtn.isSosActive());
}
}  // namespace

void setup() {
  Serial.begin(115200);
  pinMode(PIN_SOS_BTN, INPUT_PULLUP);
  pinMode(PIN_CHG_STAT, INPUT_PULLUP);
  analogReadResolution(12);

  buzzer.begin();
  gpsSerial.begin(GPS_BAUD, SERIAL_8N1, PIN_GPS_RX, PIN_GPS_TX);

  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
  Wire.beginTransmission(0x68);
  Wire.write(0x6B);
  Wire.write(0x00); // Wake MPU6050
  mpuAvailable = (Wire.endTransmission(true) == 0);

  wifiMgr.setTrustedNetworks(TRUSTED_APS, sizeof(TRUSTED_APS) / sizeof(TRUSTED_APS[0]));
  bleBeacon.begin("Disha-Safety");
}

void loop() {
  const uint32_t nowMs = millis();

  // 1. Feed GPS NMEA parser
  while (gpsSerial.available() > 0) {
    if (tinyGps.encode(gpsSerial.read()) && tinyGps.location.isUpdated() &&
        tinyGps.location.isValid()) {
      gpsMgr.updateFromFix(
          tinyGps.location.lat(), tinyGps.location.lng(),
          static_cast<float>(tinyGps.speed.mps()),
          static_cast<float>(tinyGps.hdop.hdop()),
          static_cast<uint8_t>(tinyGps.satellites.value()), nowMs);
    }
  }
  gpsMgr.tick(nowMs);

  // 2. Sample MPU6050 at 5 Hz
  if ((nowMs - lastImuMs) >= IMU_SAMPLE_INTERVAL_MS) {
    lastImuMs = nowMs;
    float ax, ay, az, gx, gy, gz;
    if (readMpu6050(ax, ay, az, gx, gy, gz)) {
      motion.update(ax, ay, az, gx, gy, gz, nowMs);
    }
  }

  // 3. Battery reading
  const uint32_t adcMv = analogReadMilliVolts(PIN_VBAT_ADC);
  const bool charging = (digitalRead(PIN_CHG_STAT) == LOW);
  const BatteryReading bat = BatteryMonitor::fromAdcMillivolts(
      adcMv, ADC_DIVIDER_RATIO, ADC_CALIBRATION_FACTOR, charging);

  // 4. SOS Button state machine
  const bool pressed = (digitalRead(PIN_SOS_BTN) == LOW);
  const auto btnEvent = sosBtn.update(pressed, nowMs);
  if (btnEvent == SosButtonEvent::COUNTDOWN_STARTED) {
    buzzer.beepPattern(150, 350, 10, nowMs);
  } else if (btnEvent == SosButtonEvent::SOS_CANCELLED) {
    buzzer.beepPattern(60, 60, 2, nowMs);
  } else if (btnEvent == SosButtonEvent::SOS_ACTIVATED) {
    currentEventId = esp_random();
    if (currentEventId == 0) currentEventId = 1;
    buzzer.beepPattern(400, 200, 5, nowMs);
    refreshBle(bat, nowMs);
    SafetyEvent sosEv{currentEventId, nowMs, true, gpsMgr.latest(),
                      motion.currentState(), bat.percent};
    buildAndSendEvent(sosEv, bat);
  }
  buzzer.tick(nowMs);

  // 5. BLE Relay Ack check
  uint32_t ackedId = 0;
  if (bleBeacon.consumeAckReceived(ackedId)) {
    Serial.printf("[BLE] Relay ACK received for event %u\n", ackedId);
  }

  // 6. Wi-Fi & Offline Queue flush
  wifiMgr.tick(nowMs);
  if (wifiMgr.isInternetAvailable() && !offlineQueue.empty()) {
    SafetyEvent queued{};
    if (offlineQueue.peek(queued)) {
      buildAndSendEvent(queued, bat);
      offlineQueue.pop();
    }
  }

  // 7. Adaptive telemetry & BLE refresh
  const uint32_t interval = sosBtn.isSosActive()
      ? INTERVAL_SOS_MS
      : (motion.currentState() == MotionState::STATIONARY
             ? INTERVAL_STATIONARY_MS
             : INTERVAL_MOVING_MS);

  if ((nowMs - lastReportMs) >= interval) {
    lastReportMs = nowMs;
    SafetyEvent ev{sosBtn.isSosActive() ? currentEventId : 0, nowMs,
                   sosBtn.isSosActive(), gpsMgr.latest(),
                   motion.currentState(), bat.percent};
    buildAndSendEvent(ev, bat);
  }

  if ((nowMs - lastBleRefreshMs) >= (sosBtn.isSosActive() ? 2000 : 10000)) {
    lastBleRefreshMs = nowMs;
    refreshBle(bat, nowMs);
  }
}
