import 'package:flutter/material.dart';

/// Delivary brand colors — Saffron Table direction.
/// Single source of truth mirrors packages/design-tokens (web).
/// Brand orange is #FF5E1F (the real brand, not the old Tailwind-default orange).
class DelivaryColors {
  DelivaryColors._();

  // Brand ramp
  static const primary = Color(0xFFFF5E1F); // brand-500
  static const primaryLight = Color(0xFFFF7A3C); // brand-400
  static const primaryDark = Color(0xFFF04205); // brand-600

  // Accents
  static const saffron = Color(0xFFF2A900); // ratings / deals
  static const noorGold = Color(0xFFE8B23A); // Souq Noor tracking / rewards
  static const teal = Color(0xFF0F6E63); // trust / secondary

  // Surfaces — warm light
  static const background = Color(0xFFFBF7F2); // warm canvas
  static const surface = Color(0xFFFFFFFF);
  static const surfaceSunken = Color(0xFFF5ECE2);

  // Surfaces — warm dark
  static const backgroundDark = Color(0xFF14110F);
  static const surfaceDark = Color(0xFF1F1A17);
  static const surfaceDark2 = Color(0xFF2A2320);

  // Text
  static const textPrimary = Color(0xFF1A1410);
  static const textSecondary = Color(0xFF6E5F54);
  static const textPrimaryDark = Color(0xFFFBF7F2);
  static const textSecondaryDark = Color(0xFFB8A99E);

  // Semantic status — unified with web tokens
  static const success = Color(0xFF2A7F4B);
  static const error = Color(0xFFDC2626);
  static const warning = Color(0xFFF59E0B);
  static const info = Color(0xFF1E5A8C);

  // Borders
  static const border = Color(0xFFEFE6DC);
  static const borderDark = Color(0xFF3A322D);
}
