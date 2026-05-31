import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:delivary_core/core.dart';
import 'app.dart';
import 'providers/core_providers.dart';
import 'features/notifications/services/fcm_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Firebase + push are optional for local/dev runs: the app must still boot
  // when no Firebase project is configured (no firebase_options.dart /
  // google-services.json). Initialize best-effort and continue on failure so
  // the UI stays reachable; once Firebase config is added these simply succeed.
  try {
    await Firebase.initializeApp();
    await FcmService().initialize();
  } catch (e, st) {
    debugPrint('Firebase/FCM init skipped (not configured): $e\n$st');
  }

  final prefs = await SharedPreferences.getInstance();

  runApp(
    ProviderScope(
      overrides: [
        preferencesProvider.overrideWithValue(PreferencesStorage(prefs)),
      ],
      child: const DelivaryApp(),
    ),
  );
}
