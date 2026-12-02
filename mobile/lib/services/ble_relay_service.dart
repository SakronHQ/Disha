import 'dart:async';
import 'dart:convert';
import 'package:flutter_blue_plus/flutter_blue_plus.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../domain/models/safety_models.dart';

const String kDishaServiceUuid = '7D2A0001-8F3B-4C9A-B1E2-00000000D15A';
const String kDishaEventCharUuid = '7D2A0002-8F3B-4C9A-B1E2-00000000D15A';
const String kDishaAckCharUuid = '7D2A0003-8F3B-4C9A-B1E2-00000000D15A';
const int kDishaCompanyId = 0xFFFF;
const String _kOfflineQueueKey = 'disha_offline_relay_queue_v1';

typedef RelayUploader = Future<bool> Function(Map<String, dynamic> report);

class BleRelayService {
  StreamSubscription<List<ScanResult>>? _scanSub;
  final Set<int> _seenEventIds = {};
  bool _scanning = false;

  bool get isScanning => _scanning;

  /// Starts BLE scanning for Disha v1 beacons.
  /// Note: OS may throttle or pause scanning if Bluetooth is off or app is force-stopped.
  Future<void> startScanning({
    required RelayUploader onUpload,
    required void Function(BleBeaconPacket packet, String remoteId) onDetected,
  }) async {
    if (_scanning) return;
    _scanning = true;

    _scanSub = FlutterBluePlus.scanResults.listen((results) async {
      for (final r in results) {
        final mfg = r.advertisementData.manufacturerData[kDishaCompanyId];
        if (mfg == null) continue;
        final pkt = BleBeaconPacket.tryParse(mfg);
        if (pkt == null || !pkt.sosActive || pkt.eventId == 0) continue;

        onDetected(pkt, r.device.remoteId.str);
        if (_seenEventIds.contains(pkt.eventId)) continue;
        _seenEventIds.add(pkt.eventId);

        await _handleSosBeacon(r.device, pkt, onUpload);
      }
    });

    await FlutterBluePlus.startScan(
      withServices: [Guid(kDishaServiceUuid)],
      continuousUpdates: true,
    );
  }

  Future<void> stopScanning() async {
    _scanning = false;
    await FlutterBluePlus.stopScan();
    await _scanSub?.cancel();
    _scanSub = null;
  }

  Future<void> _handleSosBeacon(
    BluetoothDevice device,
    BleBeaconPacket pkt,
    RelayUploader onUpload,
  ) async {
    final pos = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(
        accuracy: LocationAccuracy.high,
        timeLimit: Duration(seconds: 6),
      ),
    ).catchError((_) => Position(
          longitude: 0,
          latitude: 0,
          timestamp: DateTime.now(),
          accuracy: 999,
          altitude: 0,
          altitudeAccuracy: 0,
          heading: 0,
          headingAccuracy: 0,
          speed: 0,
          speedAccuracy: 0,
        ));

    String? enrichedDeviceId;
    double? deviceLat;
    double? deviceLng;

    // Optional GATT enrichment (5s timeout); ADV relay proceeds even if GATT fails
    try {
      await device.connect(timeout: const Duration(seconds: 5));
      final services = await device.discoverServices();
      for (final s in services) {
        if (s.uuid.str.toUpperCase() == kDishaServiceUuid) {
          for (final c in s.characteristics) {
            final u = c.uuid.str.toUpperCase();
            if (u == kDishaEventCharUuid) {
              final raw = await c.read();
              final jsonMap = jsonDecode(utf8.decode(raw)) as Map<String, dynamic>;
              enrichedDeviceId = jsonMap['deviceId'] as String?;
              deviceLat = (jsonMap['lat'] as num?)?.toDouble();
              deviceLng = (jsonMap['lng'] as num?)?.toDouble();
            } else if (u == kDishaAckCharUuid) {
              final ack = [
                0xAC,
                pkt.eventId & 0xFF,
                (pkt.eventId >> 8) & 0xFF,
                (pkt.eventId >> 16) & 0xFF,
                (pkt.eventId >> 24) & 0xFF,
              ];
              await c.write(ack, withoutResponse: false);
            }
          }
        }
      }
    } catch (_) {
      // GATT timeout or link loss is non-fatal; ADV payload + observer GPS still upload
    } finally {
      await device.disconnect().catchError((_) {});
    }

    final report = <String, dynamic>{
      'deviceId': enrichedDeviceId ?? 'disha-dev-001',
      'blePayloadBase64': base64Encode(pkt.rawBytes),
      'observerLat': pos.latitude,
      'observerLng': pos.longitude,
      'observerAccuracyM': pos.accuracy,
      if (deviceLat != null && deviceLng != null) ...{
        'deviceLat': deviceLat,
        'deviceLng': deviceLng,
      },
      'detectedAtMs': DateTime.now().millisecondsSinceEpoch,
    };

    final ok = await onUpload(report);
    if (!ok) {
      await enqueueOfflineReport(report);
    }
  }

  Future<void> enqueueOfflineReport(Map<String, dynamic> report) async {
    final prefs = await SharedPreferences.getInstance();
    final list = prefs.getStringList(_kOfflineQueueKey) ?? [];
    list.add(jsonEncode(report));
    await prefs.setStringList(_kOfflineQueueKey, list);
  }

  Future<int> flushOfflineQueue(RelayUploader onUpload) async {
    final prefs = await SharedPreferences.getInstance();
    final list = prefs.getStringList(_kOfflineQueueKey) ?? [];
    if (list.isEmpty) return 0;

    final remaining = <String>[];
    int flushed = 0;
    for (final raw in list) {
      final map = jsonDecode(raw) as Map<String, dynamic>;
      if (await onUpload(map)) {
        flushed++;
      } else {
        remaining.add(raw);
      }
    }
    await prefs.setStringList(_kOfflineQueueKey, remaining);
    return flushed;
  }
}
