import 'package:flutter/material.dart';
import '../theme/colors.dart';

class StatusBadge extends StatelessWidget {
  const StatusBadge({super.key, required this.label, required this.status});

  final String label;
  final String status;

  Color get _backgroundColor => switch (status) {
        'pending' => DelivaryColors.warning.withAlpha(30),
        'confirmed' || 'preparing' || 'ready' => DelivaryColors.info.withAlpha(30),
        'pickedUp' || 'onTheWay' => DelivaryColors.primary.withAlpha(30),
        'delivered' => DelivaryColors.success.withAlpha(30),
        'cancelled' => DelivaryColors.error.withAlpha(30),
        _ => DelivaryColors.border,
      };

  Color get _textColor => switch (status) {
        'pending' => DelivaryColors.warning,
        'confirmed' || 'preparing' || 'ready' => DelivaryColors.info,
        'pickedUp' || 'onTheWay' => DelivaryColors.primaryDark,
        'delivered' => DelivaryColors.success,
        'cancelled' => DelivaryColors.error,
        _ => DelivaryColors.textSecondary,
      };

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: _backgroundColor,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Text(label, style: TextStyle(color: _textColor, fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }
}
