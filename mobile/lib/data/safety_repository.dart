import 'dart:convert';
import 'dart:io';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:google_sign_in/google_sign_in.dart';
import '../domain/models/safety_models.dart';

// ponytail: deployed Vercel URL so no Firebase Cloud Functions / Blaze plan is needed
const String kAdminApiBaseUrl = String.fromEnvironment(
  'DISHA_API_URL',
  defaultValue: 'https://adminpanel-gamma-ten.vercel.app',
);

class SafetyRepository {
  final FirebaseAuth _auth = FirebaseAuth.instance;
  final FirebaseFirestore _db = FirebaseFirestore.instance;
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
    return _db.collection('devices').doc(deviceId).snapshots().map((snap) {
      final data = snap.data();
      if (data == null) return null;
      return DeviceStatus.fromMap(deviceId, {
        ...data,
        'batteryPct': data['lastBatteryPct'] ?? 0,
      });
    });
  }

  Stream<LocationPoint?> watchLiveLocation(String deviceId) {
    return _db.collection('devices').doc(deviceId).snapshots().map((snap) {
      final loc = snap.data()?['lastLocation'];
      if (loc is! Map) return null;
      return LocationPoint.fromMap(Map<String, dynamic>.from(loc));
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
      final token = await _auth.currentUser?.getIdToken();
      if (token == null) return false;
      final client = HttpClient();
      final req = await client.postUrl(Uri.parse('$kAdminApiBaseUrl/api/ingest-relay'));
      req.headers.contentType = ContentType.json;
      req.headers.set('Authorization', 'Bearer $token');
      req.write(jsonEncode(report));
      final res = await req.close();
      await res.drain<void>();
      client.close();
      return res.statusCode >= 200 && res.statusCode < 300;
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
