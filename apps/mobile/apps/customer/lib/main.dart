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
  await Firebase.initializeApp();

  final prefs = await SharedPreferences.getInstance();
  final fcmService = FcmService();
  await fcmService.initialize();

  runApp(
    ProviderScope(
      overrides: [
        preferencesProvider.overrideWithValue(PreferencesStorage(prefs)),
      ],
      child: const DelivaryApp(),
    ),
  );
}
