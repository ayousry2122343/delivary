import 'package:flutter/material.dart';
import 'package:delivary_core/core.dart';
import 'package:delivary_ui/ui.dart';

/// A floating card overlaid at the top of the tracking map that shows the
/// driver's ETA.  It listens to [RealtimeManager.etaUpdates] for the given
/// [orderId] and displays "Calculating…" until the first event arrives.
class EtaBanner extends StatelessWidget {
  const EtaBanner({
    super.key,
    required this.orderId,
    required this.realtimeManager,
  });

  final String orderId;
  final RealtimeManager realtimeManager;

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<EtaUpdateEvent>(
      stream: realtimeManager.etaUpdates(orderId),
      builder: (context, snapshot) {
        final String label;
        if (snapshot.hasData && snapshot.data != null) {
          final minutes = snapshot.data!.etaMinutes;
          label = 'Driver arriving in $minutes minute${minutes == 1 ? '' : 's'}';
        } else {
          label = 'Calculating…';
        }

        return Positioned(
          top: 16,
          left: 16,
          right: 16,
          child: Material(
            elevation: 4,
            borderRadius: BorderRadius.circular(12),
            color: Colors.white,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(12),
                border: Border(
                  left: BorderSide(color: DelivaryColors.primary, width: 4),
                ),
              ),
              child: Row(
                children: [
                  Icon(Icons.delivery_dining, color: DelivaryColors.primary, size: 22),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      label,
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                            fontWeight: FontWeight.w600,
                            color: DelivaryColors.primary,
                          ),
                    ),
                  ),
                  if (!snapshot.hasData)
                    SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: DelivaryColors.primary,
                      ),
                    ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
