import { describe, it } from "node:test";
import * as assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { verifyBleAdvPacket, verifyHmacHex } from "../src/security/hmac";

describe("Disha Backend HMAC & BLE Verification", () => {
  const secretHex =
    "44495348415f4445565f53454352455430313233343536373839414243444546";

  it("verifies valid Wi-Fi JSON HMAC and rejects tampered body", () => {
    const body = JSON.stringify({ deviceId: "disha-dev-001", isSos: true });
    const sig = crypto
      .createHmac("sha256", Buffer.from(secretHex, "hex"))
      .update(body)
      .digest("hex");

    assert.equal(verifyHmacHex(secretHex, body, sig), true);
    assert.equal(verifyHmacHex(secretHex, body + " ", sig), false);
  });

  it("verifies valid 20-byte BLE v1 packet and rejects tampered tag", () => {
    const pkt = Buffer.alloc(20);
    pkt[0] = 0x01; // version
    pkt[1] = 0x01 | 0x02 | (2 << 3); // SOS + GPS_VALID + RAPID_MOVEMENT
    pkt.writeUInt32LE(0x12345678, 8);
    pkt.writeUInt32LE(42, 12);
    const tag = crypto
      .createHmac("sha256", Buffer.from(secretHex, "hex"))
      .update(pkt.subarray(0, 16))
      .digest()
      .subarray(0, 4);
    tag.copy(pkt, 16);

    const parsed = verifyBleAdvPacket(secretHex, pkt);
    assert.ok(parsed);
    assert.equal(parsed.sosActive, true);
    assert.equal(parsed.gpsValid, true);
    assert.equal(parsed.motionCode, 2);
    assert.equal(parsed.eventId, 0x12345678);

    pkt[16] ^= 0xff; // tamper auth tag
    assert.equal(verifyBleAdvPacket(secretHex, pkt), null);
  });
});
