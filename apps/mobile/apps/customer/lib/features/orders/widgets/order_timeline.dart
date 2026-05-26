import 'package:flutter/material.dart';
import 'package:delivary_ui/ui.dart';

class OrderTimeline extends StatelessWidget {
  const OrderTimeline({super.key, required this.status});
  final String status;

  static const _steps = [
    _TimelineStep('pending', 'Order Placed', Icons.receipt_long_outlined),
    _TimelineStep('confirmed', 'Confirmed', Icons.check_circle_outline),
    _TimelineStep('preparing', 'Preparing', Icons.restaurant_outlined),
    _TimelineStep('ready', 'Ready', Icons.inventory_2_outlined),
    _TimelineStep('pickedUp', 'Picked Up', Icons.directions_bike_outlined),
    _TimelineStep('delivered', 'Delivered', Icons.home_outlined),
  ];

  static const _statusOrder = [
    'pending',
    'confirmed',
    'preparing',
    'ready',
    'pickedUp',
    'onTheWay',
    'delivered',
  ];

  int _currentIndex() {
    // onTheWay is treated at the same level as pickedUp visually
    final s = status == 'onTheWay' ? 'pickedUp' : status;
    final idx = _statusOrder.indexOf(s);
    return idx < 0 ? 0 : idx;
  }

  @override
  Widget build(BuildContext context) {
    final isCancelled = status == 'cancelled';
    final currentIdx = _currentIndex();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: List.generate(_steps.length, (i) {
        // Map step index to statusOrder index (step indices 0-5 map to 0,1,2,3,4,6)
        final stepStatusIdx = _statusOrder.indexOf(_steps[i].key);
        final isDone = !isCancelled && currentIdx >= stepStatusIdx;
        final isCurrent = !isCancelled && currentIdx == stepStatusIdx;
        final isLast = i == _steps.length - 1;

        final Color dotColor;
        final Color lineColor;
        if (isCancelled) {
          dotColor = DelivaryColors.error;
          lineColor = DelivaryColors.error.withAlpha(80);
        } else if (isDone) {
          dotColor = DelivaryColors.primary;
          lineColor = DelivaryColors.primary.withAlpha(80);
        } else {
          dotColor = Theme.of(context).colorScheme.outline.withAlpha(80);
          lineColor = Theme.of(context).colorScheme.outline.withAlpha(40);
        }

        return IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 32,
                child: Column(
                  children: [
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 300),
                      width: isCurrent ? 20 : 16,
                      height: isCurrent ? 20 : 16,
                      decoration: BoxDecoration(
                        color: isDone || isCancelled
                            ? dotColor
                            : Colors.transparent,
                        border: Border.all(color: dotColor, width: 2),
                        shape: BoxShape.circle,
                      ),
                      child: isCancelled && i == 0
                          ? const Icon(Icons.close, size: 10, color: Colors.white)
                          : isDone
                              ? const Icon(Icons.check, size: 10,
                                  color: Colors.white)
                              : null,
                    ),
                    if (!isLast)
                      Expanded(
                        child: Container(
                          width: 2,
                          color: lineColor,
                          margin: const EdgeInsets.symmetric(vertical: 2),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Padding(
                  padding: EdgeInsets.only(bottom: isLast ? 0 : 20),
                  child: Row(
                    children: [
                      Icon(
                        _steps[i].icon,
                        size: 18,
                        color: isDone || isCancelled
                            ? dotColor
                            : Theme.of(context)
                                .colorScheme
                                .outline
                                .withAlpha(100),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        _steps[i].label,
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                              color: isCancelled
                                  ? DelivaryColors.error
                                  : isDone
                                      ? null
                                      : Theme.of(context)
                                          .colorScheme
                                          .outline
                                          .withAlpha(120),
                              fontWeight: isCurrent
                                  ? FontWeight.bold
                                  : FontWeight.normal,
                            ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        );
      }),
    );
  }
}

class _TimelineStep {
  const _TimelineStep(this.key, this.label, this.icon);
  final String key;
  final String label;
  final IconData icon;
}
