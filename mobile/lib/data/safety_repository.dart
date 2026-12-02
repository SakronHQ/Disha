import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_database/firebase_database.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:google_sign_in/google_sign_in.dart';
import '../domain/models/safety_models.dart';

class SafetyRepository {
  final FirebaseAuth _auth = FirebaseAuth.instance;
  final FirebaseFirestore _db = FirebaseFirestore.instance;
  final FirebaseDatabase _rtdb = FirebaseDatabase.instance;
  final FirebaseFunctions _fn = FirebaseFunctions.instance;

  Stream<User?> authStateChanges() => _auth.authStateChanges();

  Future<UserCredential?> signInWithGoogle() async {
    final gUser = await GoogleSignIn().signIn();
    if (gUser == null) return null;
    final gAuth = await gUser.authentication;
    final cred = GoogleAuthProvider.credential(
      accessToken: gAuth.accessToken,
      idToken: gAuth.idToken,
    );
    final res = await _auth.signInWithCredential(cred);
    if (res.user != null) {
      await _ensureUserDoc(res.user!);
    }
    return res;
  }

  Future<void> signOut() async {
    await GoogleSignIn().signOut();
    await _auth.signOut();
  }

  Future<void> _ensureUserDoc(User user) async {
    final token = await FirebaseMessaging.instance.getToken().catchError((_) => null);
    await _db.collection('users').doc(user.uid).set({
      'uid': user.uid,
      'email': user.email ?? '',
      'displayName': user.displayName ?? 'User',
      'roles': FieldValue.arrayUnion(['DEVICE_USER']),
      if (token != null) 'fcmTokens': FieldValue.arrayUnion([token]),
      'createdAtMs': DateTime.now().millisecondsSinceEpoch,
    }, SetOptions(merge: true));
  }

  Stream<DeviceStatus?> watchDeviceStatus(String deviceId) {
    return _rtdb.ref('device_status/$deviceId').onValue.map((event) {
      final val = event.snapshot.value;
      if (val is! Map) return null;
      return DeviceStatus.fromMap(deviceId, val);
    });
  }

  Stream<LocationPoint?> watchLiveLocation(String deviceId) {
    return _rtdb.ref('live_locations/$deviceId').onValue.map((event) {
      final val = event.snapshot.value;
      if (val is! Map) return null;
      return LocationPoint.fromMap(Map<String, dynamic>.from(val));
    });
  }

  Stream<List<String>> watchAuthorizedDeviceIds(String uid) {
    return _db
        .collection('guardian_relationships')
        .where('guardianUid', isEqualTo: uid)
        .where('status', isEqualTo: 'active')
        .snapshots()
        .map((snap) =>
            snap.docs.map((d) => d.data()['deviceId'] as String).toList());
  }

  Future<String> acceptGuardianInvite(String inviteCode) async {
    final res = await _fn.httpsCallable('acceptGuardianInvite').call({
      'inviteCode': inviteCode.trim(),
    });
    return (res.data as Map)['deviceId'] as String;
  }

  Future<bool> uploadRelayReport(Map<String, dynamic> report) async {
    try {
      await _fn.httpsCallable('ingestRelayReport').call(report);
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> setCommunityRelayOptIn(String uid, bool optedIn) async {
    await _db.collection('community_relay_settings').doc(uid).set({
      'optedIn': optedIn,
      'updatedAtMs': DateTime.now().millisecondsSinceEpoch,
    }, SetOptions(merge: true));
  }
}
