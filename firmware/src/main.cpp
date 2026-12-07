#include <Arduino.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <HardwareSerial.h>
#include <TinyGPSPlus.h>
#include <U8g2lib.h>
#include <WiFi.h>
#include <Wire.h>

#include "config.h"
#include "types.h"
#include "hardware/gps/gps_manager.h"
#include "hardware/mpu6050/motion_classifier.h"
#include "hardware/sos_button/sos_button.h"
#include "hardware/buzzer/buzzer_driver.h"
#include "hardware/battery/battery_monitor.h"

namespace {
// Configure your Wi-Fi / phone hotspot and deployed Admin URL (Render / Railway)
constexpr const char* DEVICE_ID = "disha-dev-001";
constexpr const char* WIFI_SSID = "X";
constexpr const char* WIFI_PASS = "123456789";
constexpr const char* INGEST_URL = "https://disha-6rd6.onrender.com/api/ingest";

struct HttpPayload {
  char json[448];
  bool isSos;
};

HardwareSerial gpsSerial(1);
TinyGPSPlus tinyGps;
GpsManager gpsMgr(GPS_STALE_MS);
MotionClassifier motion;
// 50ms debounce, 300ms deliberate press, immediate SOS activation (0ms cancel window)
SosButton sosBtn(SOS_DEBOUNCE_MS, 300, 0);
BuzzerDriver buzzer(PIN_BUZZER);
// 1.3" SH1106 I2C OLED (0x3C) sharing GPIO 8 (SDA) / GPIO 9 (SCL) with MPU6050
U8G2_SH1106_128X64_NONAME_F_HW_I2C oled(U8G2_R0, U8X8_PIN_NONE);

QueueHandle_t httpQueue = nullptr;
portMUX_TYPE msgMux = portMUX_INITIALIZER_UNLOCKED;
char oledMessage[65] = "";
uint64_t lastAdminMsgAt = 0;
volatile bool newAdminMsgPending = false;
volatile bool wifiConnected = false;
volatile int lastHttpCode = 0;

bool mpuAvailable = false;
bool oledAvailable = false;
float lastAx = 0, lastAy = 0, lastAz = 1.0f;
float lastGx = 0, lastGy = 0, lastGz = 0;

uint32_t currentEventId = 0;
uint32_t lastImuMs = 0;
uint32_t lastReportMs = 0;
uint32_t lastOledMs = 0;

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

void enqueueTelemetry(bool isSos, const BatteryReading& bat, uint32_t nowMs) {
  if (!httpQueue) return;

  JsonDocument doc;
  doc["deviceId"] = DEVICE_ID;
  doc["isSos"] = isSos;
  doc["eventId"] = isSos ? currentEventId : 0;
  doc["uptimeMs"] = nowMs;
  doc["batteryPct"] = bat.percent;
  doc["charging"] = bat.charging;
  doc["motionState"] = MotionClassifier::stateName(motion.currentState());
  doc["ax"] = serialized(String(lastAx, 2));
  doc["ay"] = serialized(String(lastAy, 2));
  doc["az"] = serialized(String(lastAz, 2));
  doc["gx"] = serialized(String(lastGx, 1));
  doc["gy"] = serialized(String(lastGy, 1));
  doc["gz"] = serialized(String(lastGz, 1));

  const GpsFix& gps = gpsMgr.latest();
  doc["gpsValid"] = gps.isFresh;
  doc["satellites"] = gps.satellites;
  if (gps.hasFix) {
    doc["lat"] = gps.lat;
    doc["lng"] = gps.lng;
    doc["speedMps"] = gps.speedMps;
    doc["accuracyM"] = gps.accuracyM;
  }

  HttpPayload pkt{};
  pkt.isSos = isSos;
  serializeJson(doc, pkt.json, sizeof(pkt.json));

  if (xQueueSend(httpQueue, &pkt, 0) != pdTRUE && isSos) {
    // Make room if queue is full so SOS is never dropped
    HttpPayload dropped{};
    xQueueReceive(httpQueue, &dropped, 0);
    xQueueSend(httpQueue, &pkt, 0);
  }
}

void drawOled(const BatteryReading& bat) {
  if (!oledAvailable) return;
  oled.clearBuffer();
  oled.setFont(u8g2_font_6x12_tf);

  oled.setCursor(0, 12);
  if (sosBtn.isSosActive()) {
    oled.print("!! SOS ACTIVE !!");
  } else {
    oled.printf("DISHA  BAT:%u%%", bat.percent);
  }

  oled.setCursor(0, 26);
  oled.printf("WiFi:%s HTTP:%d", wifiConnected ? "OK" : "..", lastHttpCode);

  const GpsFix& gps = gpsMgr.latest();
  oled.setCursor(0, 40);
  if (gps.isFresh) {
    oled.printf("%.4f,%.4f", gps.lat, gps.lng);
  } else {
    oled.printf("GPS:Wait (Sat:%u)", gps.satellites);
  }

  oled.setCursor(0, 52);
  oled.printf("IMU:%s", MotionClassifier::stateName(motion.currentState()));

  char msgCopy[65]{};
  portENTER_CRITICAL(&msgMux);
  strncpy(msgCopy, oledMessage, sizeof(msgCopy) - 1);
  portEXIT_CRITICAL(&msgMux);
  if (msgCopy[0] != '\0') {
    oled.setCursor(0, 62);
    oled.printf("MSG:%.18s", msgCopy);
  }
  oled.sendBuffer();
}

// Core 0 task: handles Wi-Fi & HTTPClient POST so Core 1 (sensors/OLED/SOS) never freezes
void httpWorkerTask(void*) {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  uint32_t lastReconnectMs = 0;
  HttpPayload pkt{};

  for (;;) {
    wifiConnected = (WiFi.status() == WL_CONNECTED);
    if (!wifiConnected) {
      const uint32_t now = millis();
      if (now - lastReconnectMs >= 10000) {
        lastReconnectMs = now;
        WiFi.disconnect(false);
        WiFi.begin(WIFI_SSID, WIFI_PASS);
      }
      vTaskDelay(pdMS_TO_TICKS(500));
      continue;
    }

    if (xQueueReceive(httpQueue, &pkt, pdMS_TO_TICKS(250)) == pdTRUE) {
      HTTPClient http;
      http.setTimeout(5000);
      if (http.begin(INGEST_URL)) {
        http.addHeader("Content-Type", "application/json");
        lastHttpCode = http.POST(reinterpret_cast<uint8_t*>(pkt.json), strlen(pkt.json));
        if (lastHttpCode >= 200 && lastHttpCode < 300) {
          String resp = http.getString();
          JsonDocument respDoc;
          if (!deserializeJson(respDoc, resp)) {
            const char* msg = respDoc["message"] | "";
            const uint64_t msgAt = respDoc["messageAtMs"] | 0ULL;
            if (msgAt > lastAdminMsgAt) {
              lastAdminMsgAt = msgAt;
              portENTER_CRITICAL(&msgMux);
              strncpy(oledMessage, msg, sizeof(oledMessage) - 1);
              oledMessage[sizeof(oledMessage) - 1] = '\0';
              portEXIT_CRITICAL(&msgMux);
              newAdminMsgPending = (msg[0] != '\0');
              Serial.printf("[ADMIN MSG] %s\n", msg);
            }
          }
        }
        http.end();
      } else {
        lastHttpCode = -1;
      }
    }
  }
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

  Wire.beginTransmission(0x3C);
  oledAvailable = (Wire.endTransmission(true) == 0);
  Serial.printf("[INIT] MPU6050(0x68)=%d OLED(0x3C)=%d\n", mpuAvailable, oledAvailable);
  if (oledAvailable) {
    oled.begin();
    oled.clearBuffer();
    oled.setFont(u8g2_font_6x12_tf);
    oled.drawStr(0, 16, "Disha Starting...");
    oled.sendBuffer();
  }

  httpQueue = xQueueCreate(16, sizeof(HttpPayload));
  xTaskCreatePinnedToCore(httpWorkerTask, "http_worker", 8192, nullptr, 1, nullptr, 0);
}

void loop() {
  const uint32_t nowMs = millis();

  // 1. Non-blocking GPS NMEA feed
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
    if (readMpu6050(lastAx, lastAy, lastAz, lastGx, lastGy, lastGz)) {
      motion.update(lastAx, lastAy, lastAz, lastGx, lastGy, lastGz, nowMs);
    }
  }

  // 3. Battery ADC
  const uint32_t adcMv = analogReadMilliVolts(PIN_VBAT_ADC);
  const bool charging = (digitalRead(PIN_CHG_STAT) == LOW);
  const BatteryReading bat = BatteryMonitor::fromAdcMillivolts(
      adcMv, ADC_DIVIDER_RATIO, ADC_CALIBRATION_FACTOR, charging);

  // 4. Immediate SOS Button trigger + New Admin Message chirp
  if (newAdminMsgPending) {
    newAdminMsgPending = false;
    buzzer.beepPattern(80, 80, 2, nowMs);
  }
  const bool pressed = (digitalRead(PIN_SOS_BTN) == LOW);
  if (sosBtn.update(pressed, nowMs) == SosButtonEvent::SOS_ACTIVATED) {
    currentEventId = esp_random();
    if (currentEventId == 0) currentEventId = 1;
    buzzer.beepPattern(350, 150, 5, nowMs);
    enqueueTelemetry(true, bat, nowMs);
  }
  buzzer.tick(nowMs);

  // 5. Refresh 1.3" OLED at 2 Hz
  if ((nowMs - lastOledMs) >= 500) {
    lastOledMs = nowMs;
    drawOled(bat);
  }

  // 6. Adaptive HTTP telemetry (2s SOS, 5s moving, 15s stationary)
  const uint32_t interval = sosBtn.isSosActive()
      ? INTERVAL_SOS_MS
      : (motion.currentState() == MotionState::STATIONARY ? 15000 : 5000);
  if ((nowMs - lastReportMs) >= interval) {
    lastReportMs = nowMs;
    enqueueTelemetry(sosBtn.isSosActive(), bat, nowMs);
  }
}
