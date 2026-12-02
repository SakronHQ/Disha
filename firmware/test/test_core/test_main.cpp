#include <unity.h>
#include "hardware/gps/gps_manager.h"
#include "hardware/mpu6050/motion_classifier.h"
#include "hardware/sos_button/sos_button.h"
#include "hardware/battery/battery_monitor.h"
#include "security/hmac_auth.h"
#include "storage/offline_queue.h"
#include "communication/wifi/wifi_backoff.h"

void setUp() {}
void tearDown() {}

void test_gps_fresh_and_stale() {
  GpsManager gps(15000);
  gps.tick(1000);
  TEST_ASSERT_FALSE(gps.latest().hasFix);
  TEST_ASSERT_FALSE(gps.latest().isFresh);

  gps.updateFromFix(23.8103, 90.4125, 1.2f, 1.5f, 8, 2000);
  gps.tick(10000);
  TEST_ASSERT_TRUE(gps.latest().hasFix);
  TEST_ASSERT_TRUE(gps.latest().isFresh);
  TEST_ASSERT_FLOAT_WITHIN(0.01f, 3.75f, gps.latest().accuracyM);

  gps.tick(17001);
  TEST_ASSERT_TRUE(gps.latest().hasFix);
  TEST_ASSERT_FALSE(gps.latest().isFresh);
}

void test_sos_button_debounce_long_press_and_cancel() {
  SosButton btn(50, 3000, 5000);
  TEST_ASSERT_EQUAL(SosButtonEvent::NONE, btn.update(true, 100));
  // Short glitch < 50ms ignored
  TEST_ASSERT_EQUAL(SosButtonEvent::NONE, btn.update(false, 120));

  // Stable press starts at 200ms
  TEST_ASSERT_EQUAL(SosButtonEvent::NONE, btn.update(true, 200));
  TEST_ASSERT_EQUAL(SosButtonEvent::PRESS_STARTED, btn.update(true, 260));
  // Held for 3000ms -> countdown starts
  TEST_ASSERT_EQUAL(SosButtonEvent::COUNTDOWN_STARTED, btn.update(true, 3260));
  TEST_ASSERT_TRUE(btn.isInCancelWindow());
  // Release (debounced >= 50ms) and press again within 5000ms cancels
  btn.update(false, 3500);
  btn.update(false, 3560);
  btn.update(true, 3600);
  TEST_ASSERT_EQUAL(SosButtonEvent::SOS_CANCELLED, btn.update(true, 3660));
  TEST_ASSERT_FALSE(btn.isSosActive());

  // Second press held past cancel window activates SOS
  btn.update(false, 4000);
  btn.update(false, 4060);
  btn.update(true, 4100);
  TEST_ASSERT_EQUAL(SosButtonEvent::PRESS_STARTED, btn.update(true, 4160));
  TEST_ASSERT_EQUAL(SosButtonEvent::COUNTDOWN_STARTED, btn.update(true, 7160));
  TEST_ASSERT_EQUAL(SosButtonEvent::SOS_ACTIVATED, btn.update(true, 12160));
  TEST_ASSERT_TRUE(btn.isSosActive());
}

void test_motion_classification_and_rolling_buffer() {
  MotionClassifier mc;
  auto s1 = mc.update(0.0f, 0.0f, 1.0f, 0.0f, 0.0f, 0.0f, 100);
  TEST_ASSERT_EQUAL(MotionState::STATIONARY, s1.state);

  auto s2 = mc.update(0.0f, 0.0f, 3.2f, 0.0f, 0.0f, 0.0f, 300);
  TEST_ASSERT_EQUAL(MotionState::HIGH_IMPACT, s2.state);
  TEST_ASSERT_EQUAL_UINT(2, mc.bufferCount());
  TEST_ASSERT_EQUAL(MotionState::STATIONARY, mc.bufferAt(0).state);
  TEST_ASSERT_EQUAL(MotionState::HIGH_IMPACT, mc.bufferAt(1).state);
}

void test_battery_curve() {
  auto full = BatteryMonitor::fromAdcMillivolts(2100, 2.0f, 1.0f, false);
  TEST_ASSERT_EQUAL_UINT8(100, full.percent);
  TEST_ASSERT_FALSE(full.low);

  auto crit = BatteryMonitor::fromAdcMillivolts(1680, 2.0f, 1.0f, false);
  TEST_ASSERT_TRUE(crit.low);
  TEST_ASSERT_TRUE(crit.critical);
}

void test_ble_adv_payload_and_hmac() {
  uint8_t secret[32];
  for (int i = 0; i < 32; ++i) secret[i] = static_cast<uint8_t>(i + 1);
  auto pkt1 = dishasec::buildBleAdvPayload(
      secret, 10, true, true, false, MotionState::RAPID_MOVEMENT, 0x12345678, 42);
  auto pkt2 = dishasec::buildBleAdvPayload(
      secret, 11, true, true, false, MotionState::RAPID_MOVEMENT, 0x12345678, 42);

  TEST_ASSERT_EQUAL_UINT8(0x01, pkt1[0]);
  TEST_ASSERT_TRUE((pkt1[1] & 0x01) != 0); // SOS_ACTIVE
  TEST_ASSERT_TRUE((pkt1[1] & 0x02) != 0); // GPS_VALID
  // Rotating window changes ephemeral_id and auth_tag
  TEST_ASSERT_NOT_EQUAL(pkt1[2], pkt2[2]);
  TEST_ASSERT_NOT_EQUAL(pkt1[16], pkt2[16]);
}

void test_offline_queue_dedup() {
  OfflineQueue q;
  SafetyEvent ev1{101, 1000, true, GpsFix{}, MotionState::STATIONARY, 80};
  TEST_ASSERT_TRUE(q.push(ev1));
  TEST_ASSERT_FALSE(q.push(ev1)); // duplicate SOS eventId rejected
  TEST_ASSERT_EQUAL_UINT(1, q.size());
  SafetyEvent out{};
  TEST_ASSERT_TRUE(q.peek(out));
  TEST_ASSERT_EQUAL_UINT32(101, out.eventId);
  TEST_ASSERT_TRUE(q.pop());
  TEST_ASSERT_TRUE(q.empty());
}

void test_wifi_backoff() {
  WifiBackoff wb(5000, 60000);
  TEST_ASSERT_EQUAL_UINT32(5000, wb.currentDelayMs());
  wb.recordFailure(5000);
  TEST_ASSERT_EQUAL_UINT32(10000, wb.currentDelayMs());
  wb.recordFailure(15000);
  TEST_ASSERT_EQUAL_UINT32(20000, wb.currentDelayMs());
  wb.recordSuccess();
  TEST_ASSERT_EQUAL_UINT32(5000, wb.currentDelayMs());
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_gps_fresh_and_stale);
  RUN_TEST(test_sos_button_debounce_long_press_and_cancel);
  RUN_TEST(test_motion_classification_and_rolling_buffer);
  RUN_TEST(test_battery_curve);
  RUN_TEST(test_ble_adv_payload_and_hmac);
  RUN_TEST(test_offline_queue_dedup);
  RUN_TEST(test_wifi_backoff);
  return UNITY_END();
}
