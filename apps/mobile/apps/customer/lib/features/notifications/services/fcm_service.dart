import 'dart:io';
import 'dart:developer' as developer;
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:delivary_core/core.dart';

class FcmService {
  FcmService();

  /// Requests notification permission, retrieves the FCM token, and sets up
  /// a foreground message listener.
  Future<void> initialize() async {
    // Request permission (required on iOS; harmless on Android)
    final settings = await FirebaseMessaging.instance.requestPermission(
      alert: true,
      badge: true,
      sound: true,
    );

    developer.log(
      'Notification permission status: ${settings.authorizationStatus}',
      name: 'FcmService',
    );

    // Listen for messages while the app is in the foreground
    FirebaseMessaging.onMessage.listen(onForegroundMessage);
  }

  /// Returns the current FCM registration token, or null if unavailable.
  Future<String?> getToken() async {
    try {
      final token = await FirebaseMessaging.instance.getToken();
      developer.log('FCM token: $token', name: 'FcmService');
      return token;
    } catch (e) {
      developer.log('Failed to get FCM token: $e', name: 'FcmService', error: e);
      return null;
    }
  }

  /// Sends the FCM token and current platform identifier to the backend.
  Future<void> registerWithBackend(NotificationsApi api) async {
    final token = await getToken();
    if (token == null) {
      developer.log('Skipping device registration — token is null', name: 'FcmService');
      return;
    }

    final platform = Platform.isAndroid ? 'android' : 'ios';

    try {
      await api.registerDevice(token: token, platform: platform);
      developer.log('Device registered with backend (platform: $platform)', name: 'FcmService');
    } catch (e) {
      developer.log('Device registration failed: $e', name: 'FcmService', error: e);
    }
  }

  /// Called for every FCM message received while the app is in the foreground.
  void onForegroundMessage(RemoteMessage message) {
    developer.log(
      'Foreground FCM message — '
      'title: ${message.notification?.title}, '
      'body: ${message.notification?.body}, '
      'data: ${message.data}',
      name: 'FcmService',
    );
  }
}
