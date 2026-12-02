import 'package:flutter_test/flutter_test.dart';
import 'package:disha_safety/domain/models/safety_models.dart';

void main() {
  test('BleBeaconPacket parses valid 20-byte v1 SOS packet', () {
    final bytes = List<int>.filled(20, 0);
    bytes[0] = 0x01; // version
    bytes[1] = 0x01 | 0x02 | (2 << 3); // SOS + GPS_VALID + RAPID_MOVEMENT
    bytes[8] = 0x78;
    bytes[9] = 0x56;
    bytes[10] = 0x34;
    bytes[11] = 0x12;

    final pkt = BleBeaconPacket.tryParse(bytes);
    expect(pkt, isNotNull);
    expect(pkt!.sosActive, isTrue);
    expect(pkt.gpsValid, isTrue);
    expect(pkt.motionState, MotionState.rapidMovement);
    expect(pkt.eventId, 0x12345678);
  });

  test('BleBeaconPacket rejects wrong version or short packet', () {
    expect(BleBeaconPacket.tryParse([0x01, 0x01]), isNull);
    final badVer = List<int>.filled(20, 0)..[0] = 0x02;
    expect(BleBeaconPacket.tryParse(badVer), isNull);
  });
}
