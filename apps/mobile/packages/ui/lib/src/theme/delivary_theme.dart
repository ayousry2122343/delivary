import 'package:flutter/material.dart';
import 'colors.dart';
import 'typography.dart';

/// Delivary app theme — Saffron Table. Built entirely from [DelivaryColors]
/// (which mirror `packages/design-tokens`) so the brand stays the single source
/// of truth. `light()` and `dark()` share one builder to guarantee parity.
class DelivaryTheme {
  DelivaryTheme._();

  static ThemeData light() => _base(Brightness.light);
  static ThemeData dark() => _base(Brightness.dark);

  /// The brand [ColorScheme] for a brightness — Saffron surfaces pinned to the
  /// design tokens. Exposed so consumers (and tests) can read brand roles
  /// without building the full (font-loading) [ThemeData].
  static ColorScheme colorScheme(Brightness brightness) {
    final dark = brightness == Brightness.dark;
    // fromSeed gives harmonious derived roles; copyWith pins the brand-critical
    // ones to the exact design tokens (Saffron surfaces + brand/teal/saffron).
    return ColorScheme.fromSeed(
      seedColor: DelivaryColors.primary,
      brightness: brightness,
    ).copyWith(
      primary: DelivaryColors.primary,
      onPrimary: Colors.white,
      secondary: DelivaryColors.teal,
      tertiary: DelivaryColors.saffron,
      error: DelivaryColors.error,
      surface: dark ? DelivaryColors.surfaceDark : DelivaryColors.surface,
      onSurface:
          dark ? DelivaryColors.textPrimaryDark : DelivaryColors.textPrimary,
      onSurfaceVariant: dark
          ? DelivaryColors.textSecondaryDark
          : DelivaryColors.textSecondary,
      outline: dark ? DelivaryColors.borderDark : DelivaryColors.border,
    );
  }

  static ThemeData _base(Brightness brightness) {
    final dark = brightness == Brightness.dark;
    final scheme = colorScheme(brightness);
    final canvas =
        dark ? DelivaryColors.backgroundDark : DelivaryColors.background;
    final surface = dark ? DelivaryColors.surfaceDark : DelivaryColors.surface;
    final ink =
        dark ? DelivaryColors.textPrimaryDark : DelivaryColors.textPrimary;
    final inkSoft =
        dark ? DelivaryColors.textSecondaryDark : DelivaryColors.textSecondary;
    final line = dark ? DelivaryColors.borderDark : DelivaryColors.border;
    final sunken =
        dark ? DelivaryColors.surfaceDark2 : DelivaryColors.surfaceSunken;

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      textTheme: DelivaryTypography.textTheme(),
      scaffoldBackgroundColor: canvas, // warm Saffron canvas (not pure white)
      appBarTheme: AppBarTheme(
        backgroundColor: canvas,
        foregroundColor: ink,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        centerTitle: true,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: DelivaryColors.primary,
          foregroundColor: Colors.white,
          elevation: 0,
          minimumSize: const Size(double.infinity, 48),
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: DelivaryColors.primary,
          minimumSize: const Size(double.infinity, 48),
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          side: const BorderSide(color: DelivaryColors.primary),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(foregroundColor: DelivaryColors.primary),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surface,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: line),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: line),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          // brand-400 focus ring — "the one action" reads instantly.
          borderSide:
              const BorderSide(color: DelivaryColors.primaryLight, width: 2),
        ),
        hintStyle: TextStyle(color: inkSoft),
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      ),
      cardTheme: CardThemeData(
        color: surface,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: line),
        ),
      ),
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: surface,
        selectedItemColor: DelivaryColors.primary,
        unselectedItemColor: inkSoft,
        type: BottomNavigationBarType.fixed,
        elevation: 0,
      ),
      dividerTheme: DividerThemeData(color: line, thickness: 1, space: 1),
      chipTheme: ChipThemeData(
        backgroundColor: sunken,
        side: BorderSide.none,
        labelStyle: TextStyle(color: ink),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    );
  }
}
