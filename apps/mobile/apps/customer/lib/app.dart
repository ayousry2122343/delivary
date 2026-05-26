import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:delivary_ui/ui.dart';
import 'providers/core_providers.dart';
import 'router.dart';

class DelivaryApp extends ConsumerWidget {
  const DelivaryApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final locale = ref.watch(localeProvider);
    final router = ref.watch(routerProvider);

    return MaterialApp.router(
      title: 'Delivary',
      debugShowCheckedModeBanner: false,
      theme: DelivaryTheme.light(),
      darkTheme: DelivaryTheme.dark(),
      themeMode: ThemeMode.system,
      locale: Locale(locale),
      supportedLocales: const [Locale('en'), Locale('ar')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      routerConfig: router,
    );
  }
}
