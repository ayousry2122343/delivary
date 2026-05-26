import 'package:flutter/material.dart';

enum DelivaryButtonVariant { primary, outline, text }

class DelivaryButton extends StatelessWidget {
  const DelivaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.variant = DelivaryButtonVariant.primary,
    this.isLoading = false,
    this.icon,
    this.fullWidth = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final DelivaryButtonVariant variant;
  final bool isLoading;
  final IconData? icon;
  final bool fullWidth;

  @override
  Widget build(BuildContext context) {
    final child = isLoading
        ? const SizedBox(
            height: 20, width: 20,
            child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
          )
        : icon != null
            ? Row(
                mainAxisSize: fullWidth ? MainAxisSize.max : MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [Icon(icon, size: 20), const SizedBox(width: 8), Text(label)],
              )
            : Text(label);

    return switch (variant) {
      DelivaryButtonVariant.primary => ElevatedButton(
          onPressed: isLoading ? null : onPressed, child: child),
      DelivaryButtonVariant.outline => OutlinedButton(
          onPressed: isLoading ? null : onPressed, child: child),
      DelivaryButtonVariant.text => TextButton(
          onPressed: isLoading ? null : onPressed, child: child),
    };
  }
}
