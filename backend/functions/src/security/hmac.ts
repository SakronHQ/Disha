import * as crypto from "node:crypto";

export function verifyHmacHex(
  secretHex: string,
  payload: string | Buffer,
  signatureHex: string
): boolean {
  if (!/^[0-9a-fA-F]{64}$/.test(signatureHex)) return false;
  const key = Buffer.from(secretHex, "hex");
  const expected = crypto.createHmac("sha256", key).update(payload).digest();
  const actual = Buffer.from(signatureHex, "hex");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export interface ParsedBlePacket {
  version: number;
  sosActive: boolean;
  gpsValid: boolean;
  lowBattery: boolean;
  motionCode: number;
  ephemeralIdHex: string;
  eventId: number;
  bootUptimeS: number;
}

export function verifyBleAdvPacket(
  secretHex: string,
  packet: Buffer
): ParsedBlePacket | null {
  if (packet.length !== 20 || packet[0] !== 0x01) return null;
  const key = Buffer.from(secretHex, "hex");
  const expectedTag = crypto
    .createHmac("sha256", key)
    .update(packet.subarray(0, 16))
    .digest()
    .subarray(0, 4);

  if (!crypto.timingSafeEqual(expectedTag, packet.subarray(16, 20))) {
    return null;
  }

  const flags = packet[1];
  return {
    version: packet[0],
    sosActive: (flags & 0x01) !== 0,
    gpsValid: (flags & 0x02) !== 0,
    lowBattery: (flags & 0x04) !== 0,
    motionCode: (flags >> 3) & 0x07,
    ephemeralIdHex: packet.subarray(2, 8).toString("hex"),
    eventId: packet.readUInt32LE(8),
    bootUptimeS: packet.readUInt32LE(12),
  };
}
