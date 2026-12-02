#include "ble_beacon.h"
#include "config.h"

#ifdef ARDUINO
#include <NimBLEDevice.h>
#include <cstring>

namespace {
NimBLECharacteristic* gEventChar = nullptr;
NimBLECharacteristic* gAckChar = nullptr;
NimBLEAdvertising* gAdv = nullptr;
volatile bool gAckFlag = false;
volatile uint32_t gAckEventId = 0;

class AckCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* pChar) override {
    std::string val = pChar->getValue();
    if (val.size() >= 5 && static_cast<uint8_t>(val[0]) == 0xAC) {
      gAckEventId = static_cast<uint8_t>(val[1]) |
                    (static_cast<uint8_t>(val[2]) << 8) |
                    (static_cast<uint8_t>(val[3]) << 16) |
                    (static_cast<uint8_t>(val[4]) << 24);
      gAckFlag = true;
    }
  }
};
AckCallbacks gAckCallbacks;
}  // namespace

void BleBeacon::begin(const char* deviceLabel) {
  NimBLEDevice::init(deviceLabel);
  NimBLEDevice::setPower(ESP_PWR_LVL_P9);

  NimBLEServer* server = NimBLEDevice::createServer();
  NimBLEService* svc = server->createService(BLE_SERVICE_UUID);

  gEventChar = svc->createCharacteristic(
      BLE_CHAR_EVENT_UUID, NIMBLE_PROPERTY::READ | NIMBLE_PROPERTY::NOTIFY);
  gAckChar = svc->createCharacteristic(
      BLE_CHAR_ACK_UUID, NIMBLE_PROPERTY::WRITE);
  gAckChar->setCallbacks(&gAckCallbacks);

  svc->start();
  gAdv = NimBLEDevice::getAdvertising();
  gAdv->addServiceUUID(BLE_SERVICE_UUID);
}

void BleBeacon::updateAdvertising(const std::array<uint8_t, 20>& payload,
                                  bool sosActive) {
  if (!gAdv) return;
  gAdv->stop();

  NimBLEAdvertisementData advData;
  advData.setFlags(BLE_HS_ADV_F_DISC_GEN | BLE_HS_ADV_F_BREDR_UNSUP);
  advData.setCompleteServices(NimBLEUUID(BLE_SERVICE_UUID));

  // Prepend 2-byte Company ID (little-endian 0xFFFF) + 20-byte protocol v1 payload
  std::string mfg(22, '\0');
  mfg[0] = static_cast<char>(BLE_COMPANY_ID & 0xFF);
  mfg[1] = static_cast<char>((BLE_COMPANY_ID >> 8) & 0xFF);
  std::memcpy(&mfg[2], payload.data(), 20);
  advData.setManufacturerData(mfg);

  gAdv->setAdvertisementData(advData);
  // 100-150ms in SOS mode, 1000ms in normal mode
  gAdv->setMinInterval(sosActive ? 160 : 1600);
  gAdv->setMaxInterval(sosActive ? 240 : 1920);
  gAdv->start();
}

void BleBeacon::updateGattEventJson(const char* json) {
  if (!gEventChar) return;
  gEventChar->setValue(reinterpret_cast<const uint8_t*>(json), std::strlen(json));
  gEventChar->notify();
}

bool BleBeacon::consumeAckReceived(uint32_t& outEventId) {
  if (!gAckFlag) return false;
  outEventId = gAckEventId;
  gAckFlag = false;
  return true;
}
#else
void BleBeacon::begin(const char*) {}
void BleBeacon::updateAdvertising(const std::array<uint8_t, 20>&, bool) {}
void BleBeacon::updateGattEventJson(const char*) {}
bool BleBeacon::consumeAckReceived(uint32_t&) { return false; }
#endif
