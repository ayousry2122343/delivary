import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Delivary typography — mirrors the web design system's font pairing:
///   • Display / headings: Plus Jakarta Sans (Latin) + Cairo (Arabic fallback)
///   • Body / labels:      IBM Plex Sans (Latin) + IBM Plex Sans Arabic (fallback)
///
/// The Arabic fallback families let a single [TextTheme] render both scripts
/// correctly: Latin glyphs use the primary face, Arabic glyphs fall back to the
/// paired Arabic face (Cairo for display, IBM Plex Sans Arabic for body).
class DelivaryTypography {
  DelivaryTypography._();

  // Registered Arabic fallback family names (resolved on first use).
  static final String _arDisplay = GoogleFonts.cairo().fontFamily!;
  static final String _arBody = GoogleFonts.ibmPlexSansArabic().fontFamily!;

  // GoogleFonts.*() set fontFamily themselves and don't accept
  // fontFamilyFallback, so the Arabic fallback is attached via copyWith.
  static TextStyle _display(double size, FontWeight weight) =>
      GoogleFonts.plusJakartaSans(
        fontSize: size,
        fontWeight: weight,
        letterSpacing: size * -0.02, // tight tracking on display headings
        height: 1.2,
      ).copyWith(fontFamilyFallback: [_arDisplay]);

  static TextStyle _body(double size, FontWeight weight) =>
      GoogleFonts.ibmPlexSans(
        fontSize: size,
        fontWeight: weight,
        height: 1.45,
      ).copyWith(fontFamilyFallback: [_arBody]);

  static TextTheme textTheme() => TextTheme(
        displayLarge: _display(32, FontWeight.w800),
        displayMedium: _display(28, FontWeight.w800),
        displaySmall: _display(24, FontWeight.bold),
        headlineLarge: _display(22, FontWeight.w700),
        headlineMedium: _display(20, FontWeight.w700),
        headlineSmall: _display(18, FontWeight.w600),
        titleLarge: _display(16, FontWeight.w600),
        titleMedium: _body(14, FontWeight.w600),
        titleSmall: _body(12, FontWeight.w600),
        bodyLarge: _body(16, FontWeight.normal),
        bodyMedium: _body(14, FontWeight.normal),
        bodySmall: _body(12, FontWeight.normal),
        labelLarge: _body(14, FontWeight.w600),
        labelMedium: _body(12, FontWeight.w500),
        labelSmall: _body(10, FontWeight.w500),
      );

  /// Tabular-figures style for prices / numerals (IBM Plex Mono), matching the
  /// web's `font-num tabular-nums` treatment.
  static TextStyle mono(double size, {FontWeight weight = FontWeight.w500}) =>
      GoogleFonts.ibmPlexMono(
        fontSize: size,
        fontWeight: weight,
        fontFeatures: const [FontFeature.tabularFigures()],
      );
}
