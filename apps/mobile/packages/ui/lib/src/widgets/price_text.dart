import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

class PriceText extends StatelessWidget {
  const PriceText({
    super.key,
    required this.amount,
    this.currency = 'EGP',
    this.locale,
    this.style,
    this.strikethrough = false,
  });

  final double amount;
  final String currency;
  final String? locale;
  final TextStyle? style;
  final bool strikethrough;

  @override
  Widget build(BuildContext context) {
    final effectiveLocale = locale ?? Localizations.localeOf(context).languageCode;
    final formatter = NumberFormat.currency(
      locale: effectiveLocale == 'ar' ? 'ar_EG' : 'en_EG',
      symbol: effectiveLocale == 'ar' ? 'ج.م' : 'EGP',
      decimalDigits: 2,
    );

    return Text(
      formatter.format(amount),
      style: (style ?? DefaultTextStyle.of(context).style).copyWith(
        decoration: strikethrough ? TextDecoration.lineThrough : null,
      ),
    );
  }
}
