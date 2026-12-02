enum UserRole { deviceUser, guardian, communityRelayUser, admin }

enum MotionState {
  stationary,
  normalMovement,
  rapidMovement,
  highImpact,
  unknown;

  static MotionState fromCode(int code) {
    return switch (code) {
      0 => MotionState.stationary,
      1 => MotionState.normalMovement,
      2 => MotionState.rapidMovement,
      3 => MotionState.highImpact,
      _ => MotionState.unknown,
    };
  }

  static MotionState fromString(String? value) {
    return switch (value) {
      'STATIONARY' => MotionState.stationary,
      'NORMAL_MOVEMENT' => MotionState.normalMovement,
      'RAPID_MOVEMENT' => MotionState.rapidMovement,
      'HIGH_IMPACT' => MotionState.highImpact,
      _ => MotionState.unknown,
    };
  }

  String get apiName => switch (this) {
        MotionState.stationary => 'STATIONARY',
        MotionState.normalMovement => 'NORMAL_MOVEMENT',
        MotionState.rapidMovement => 'RAPID_MOVEMENT',
        MotionState.highImpact => 'HIGH_IMPACT',
        MotionState.unknown => 'UNKNOWN',
      };
}

class LocationPoint {
  final double lat;
  final double lng;
  final double accuracyM;
  final double speedMps;
  final int timestampMs;
  final String source; // 'device' | 'relay'
  final double? observerAccuracyM;

  const LocationPoint({
    required this.lat,
    required this.lng,
    required this.accuracyM,
    required this.speedMps,
    required this.timestampMs,
    required this.source,
    this.observerAccuracyM,
  });

  factory LocationPoint.fromMap(Map<String, dynamic> map) => LocationPoint(
        lat: (map['lat'] as num).toDouble(),
        lng: (map['lng'] as num).toDouble(),
        accuracyM: (map['accuracyM'] as num?)?.toDouble() ?? 999.0,
        speedMps: (map['speedMps'] as num?)?.toDouble() ?? 0.0,
        timestampMs: (map['timestampMs'] as num).toInt(),
        source: (map['source'] as String?) ?? 'device',
        observerAccuracyM: (map['observerAccuracyM'] as num?)?.toDouble(),
      );

  Map<String, dynamic> toMap() => {
        'lat': lat,
        'lng': lng,
        'accuracyM': accuracyM,
        'speedMps': speedMps,
        'timestampMs': timestampMs,
        'source': source,
        if (observerAccuracyM != null) 'observerAccuracyM': observerAccuracyM,
      };
}

class BleBeaconPacket {
  final int version;
  final bool sosActive;
  final bool gpsValid;
  final bool lowBattery;
  final MotionState motionState;
  final List<int> ephemeralId; // 6 bytes
  final int eventId; // uint32
  final int bootUptimeS; // uint32
  final List<int> authTag; // 4 bytes
  final List<int> rawBytes; // full 20 bytes

  const BleBeaconPacket({
    required this.version,
    required this.sosActive,
    required this.gpsValid,
    required this.lowBattery,
    required this.motionState,
    required this.ephemeralId,
    required this.eventId,
    required this.bootUptimeS,
    required this.authTag,
    required this.rawBytes,
  });

  /// Parses the 20-byte Disha BLE v1 Manufacturer Specific Data payload.
  static BleBeaconPacket? tryParse(List<int> bytes) {
    if (bytes.length < 20 || bytes[0] != 0x01) return null;
    final flags = bytes[1];
    final eventId = bytes[8] | (bytes[9] << 8) | (bytes[10] << 16) | (bytes[11] << 24);
    final uptime = bytes[12] | (bytes[13] << 8) | (bytes[14] << 16) | (bytes[15] << 24);
    return BleBeaconPacket(
      version: bytes[0],
      sosActive: (flags & 0x01) != 0,
      gpsValid: (flags & 0x02) != 0,
      lowBattery: (flags & 0x04) != 0,
      motionState: MotionState.fromCode((flags >> 3) & 0x07),
      ephemeralId: bytes.sublist(2, 8),
      eventId: eventId,
      bootUptimeS: uptime,
      authTag: bytes.sublist(16, 20),
      rawBytes: List<int>.from(bytes.sublist(0, 20)),
    );
  }
}

class DeviceStatus {
  final String deviceId;
  final bool online;
  final int batteryPct;
  final bool charging;
  final MotionState motionState;
  final bool sosActive;
  final int activeEventId;
  final int lastSeenMs;
  final bool gpsValid;

  const DeviceStatus({
    required this.deviceId,
    required this.online,
    required this.batteryPct,
    required this.charging,
    required this.motionState,
    required this.sosActive,
    required this.activeEventId,
    required this.lastSeenMs,
    required this.gpsValid,
  });

  factory DeviceStatus.fromMap(String deviceId, Map<dynamic, dynamic> map) =>
      DeviceStatus(
        deviceId: deviceId,
        online: map['online'] == true,
        batteryPct: (map['batteryPct'] as num?)?.toInt() ?? 0,
        charging: map['charging'] == true,
        motionState: MotionState.fromString(map['motionState'] as String?),
        sosActive: map['sosActive'] == true,
        activeEventId: (map['activeEventId'] as num?)?.toInt() ?? 0,
        lastSeenMs: (map['lastSeenMs'] as num?)?.toInt() ?? 0,
        gpsValid: map['gpsValid'] == true,
      );
}
