import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../data/safety_repository.dart';
import '../domain/models/safety_models.dart';
import '../services/ble_relay_service.dart';

final safetyRepoProvider = Provider((_) => SafetyRepository());
final bleRelayServiceProvider = Provider((_) => BleRelayService());

final authStateProvider = StreamProvider<User?>((ref) {
  return ref.watch(safetyRepoProvider).authStateChanges();
});

final authorizedDeviceIdsProvider =
    StreamProvider.family<List<String>, String>((ref, uid) {
  return ref.watch(safetyRepoProvider).watchAuthorizedDeviceIds(uid);
});

final deviceStatusProvider =
    StreamProvider.family<DeviceStatus?, String>((ref, deviceId) {
  return ref.watch(safetyRepoProvider).watchDeviceStatus(deviceId);
});

final liveLocationProvider =
    StreamProvider.family<LocationPoint?, String>((ref, deviceId) {
  return ref.watch(safetyRepoProvider).watchLiveLocation(deviceId);
});

final relayOptInProvider = StateProvider<bool>((_) => false);
final relayScanningProvider = StateProvider<bool>((_) => false);
final relayDetectionsProvider = StateProvider<int>((_) => 0);
