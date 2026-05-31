import 'package:delivary_ui/ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('DelivaryTheme.colorScheme', () {
    test('light maps the brand + Saffron tokens', () {
      final s = DelivaryTheme.colorScheme(Brightness.light);
      expect(s.brightness, Brightness.light);
      expect(s.primary, DelivaryColors.primary);
      expect(s.secondary, DelivaryColors.teal);
      expect(s.tertiary, DelivaryColors.saffron);
      expect(s.error, DelivaryColors.error);
      expect(s.surface, DelivaryColors.surface);
      expect(s.onSurface, DelivaryColors.textPrimary);
      expect(s.onSurfaceVariant, DelivaryColors.textSecondary);
      expect(s.outline, DelivaryColors.border);
    });

    test('dark maps the brand + dark Saffron surfaces', () {
      final s = DelivaryTheme.colorScheme(Brightness.dark);
      expect(s.brightness, Brightness.dark);
      expect(s.primary, DelivaryColors.primary);
      expect(s.surface, DelivaryColors.surfaceDark);
      expect(s.onSurface, DelivaryColors.textPrimaryDark);
      expect(s.onSurfaceVariant, DelivaryColors.textSecondaryDark);
      expect(s.outline, DelivaryColors.borderDark);
    });
  });

  group('DelivaryColors (mirror of design-tokens)', () {
    test('brand + Saffron surface values match the token truth', () {
      expect(DelivaryColors.primary, const Color(0xFFFF5E1F)); // brand-500
      expect(DelivaryColors.background, const Color(0xFFFBF7F2)); // canvas
      expect(DelivaryColors.surface, const Color(0xFFFFFFFF));
      expect(DelivaryColors.backgroundDark, const Color(0xFF14110F));
      expect(DelivaryColors.surfaceDark, const Color(0xFF1F1A17));
      expect(DelivaryColors.teal, const Color(0xFF0F6E63));
      expect(DelivaryColors.saffron, const Color(0xFFF2A900));
    });
  });

  // The full ThemeData builds GoogleFonts TextStyles (fetched at runtime in the
  // real app); inside testWidgets the load is tolerated, so this is where the
  // font-dependent theme is exercised end-to-end.
  group('DelivaryTheme full ThemeData', () {
    testWidgets('light/dark apply with Saffron canvas + brand + parity',
        (tester) async {
      final light = DelivaryTheme.light();
      final dark = DelivaryTheme.dark();

      // Saffron warm canvas — NOT pure white.
      expect(light.scaffoldBackgroundColor, DelivaryColors.background);
      expect(light.scaffoldBackgroundColor, isNot(DelivaryColors.surface));
      expect(dark.scaffoldBackgroundColor, DelivaryColors.backgroundDark);

      // Warm appbar (matches canvas), light + dark.
      expect(light.appBarTheme.backgroundColor, DelivaryColors.background);
      expect(dark.appBarTheme.backgroundColor, DelivaryColors.backgroundDark);

      // Component-theme parity — dark used to be missing card/bottomNav/outlined.
      for (final t in [light, dark]) {
        expect(t.useMaterial3, isTrue);
        expect(t.cardTheme.shape, isNotNull);
        expect(t.outlinedButtonTheme.style, isNotNull);
        expect(
          t.bottomNavigationBarTheme.selectedItemColor,
          DelivaryColors.primary,
        );
      }

      await tester.pumpWidget(
        MaterialApp(
          theme: light,
          darkTheme: dark,
          home: const Scaffold(body: Center(child: Text('Delivary'))),
        ),
      );
      expect(find.text('Delivary'), findsOneWidget);
      final ctx = tester.element(find.text('Delivary'));
      expect(Theme.of(ctx).colorScheme.primary, DelivaryColors.primary);
    });
  });
}
