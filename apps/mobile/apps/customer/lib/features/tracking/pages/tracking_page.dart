import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:delivary_core/core.dart';
import 'package:delivary_ui/ui.dart';
import 'package:delivary_maps/maps.dart';
import '../providers/tracking_providers.dart';
import '../widgets/eta_banner.dart';
import '../../../providers/core_providers.dart';
import '../../../l10n/app_localizations.dart';

/// Full-screen live tracking page.
///
/// Route: /orders/:id/tracking
/// GoRouter passes the order id through [state.pathParameters['id']].
class TrackingPage extends ConsumerStatefulWidget {
  const TrackingPage({super.key, required this.orderId});

  final String orderId;

  // Convenience factory used by GoRouter.
  factory TrackingPage.fromRouteState(GoRouterState state) =>
      TrackingPage(orderId: state.pathParameters['id']!);

  @override
  ConsumerState<TrackingPage> createState() => _TrackingPageState();
}

class _TrackingPageState extends ConsumerState<TrackingPage> {
  @override
  void initState() {
    super.initState();
    // Connect the WebSocket and subscribe as early as possible so the banner
    // and map receive events without waiting for the first build cycle.
    final realtime = ref.read(realtimeProvider);
    realtime.connect().then((_) => realtime.subscribe(widget.orderId));
  }

  @override
  void dispose() {
    // Unsubscribe when navigating away.  The provider's own onDispose will also
    // handle this, but calling it here ensures it happens synchronously.
    ref.read(realtimeProvider).unsubscribe(widget.orderId);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final orderAsync = ref.watch(trackingOrderProvider(widget.orderId));
    final controller = ref.watch(trackingControllerProvider(widget.orderId));
    final realtime = ref.read(realtimeProvider);

    return Scaffold(
      extendBodyBehindAppBar: true,
      appBar: AppBar(
        title: Text(l10n.trackOrder),
        backgroundColor: Colors.white.withAlpha(230),
        foregroundColor: Colors.black87,
        elevation: 0,
        leading: BackButton(
          onPressed: () => context.canPop() ? context.pop() : context.go('/orders'),
        ),
      ),
      body: Stack(
        children: [
          // ---------------------------------------------------------------
          // Map fills the entire screen
          // ---------------------------------------------------------------
          TrackingMapWidget(
            trackingStream: controller.stateStream,
          ),

          // ---------------------------------------------------------------
          // ETA banner — floated at the top of the map, below the AppBar
          // ---------------------------------------------------------------
          Padding(
            padding: EdgeInsets.only(
              top: MediaQuery.of(context).padding.top + kToolbarHeight + 8,
            ),
            child: EtaBanner(
              orderId: widget.orderId,
              realtimeManager: realtime,
            ),
          ),

          // ---------------------------------------------------------------
          // Bottom card: current order status
          // ---------------------------------------------------------------
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: _OrderStatusCard(orderAsync: orderAsync),
          ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Private widgets
// ---------------------------------------------------------------------------

class _OrderStatusCard extends StatelessWidget {
  const _OrderStatusCard({required this.orderAsync});

  final AsyncValue<Order> orderAsync;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withAlpha(25),
            blurRadius: 16,
            offset: const Offset(0, -4),
          ),
        ],
      ),
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        20 + MediaQuery.of(context).padding.bottom,
      ),
      child: orderAsync.when(
        data: (order) => _StatusContent(order: order),
        loading: () => const SizedBox(
          height: 80,
          child: Center(child: CircularProgressIndicator()),
        ),
        error: (e, _) => SizedBox(
          height: 60,
          child: Center(
            child: Text(l10n.couldNotLoadOrderStatus),
          ),
        ),
      ),
    );
  }
}

class _StatusContent extends StatelessWidget {
  const _StatusContent({required this.order});

  final Order order;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Drag handle
        Center(
          child: Container(
            width: 36,
            height: 4,
            margin: const EdgeInsets.only(bottom: 16),
            decoration: BoxDecoration(
              color: Colors.grey.shade300,
              borderRadius: BorderRadius.circular(2),
            ),
          ),
        ),

        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Order #${order.id.length > 8 ? order.id.substring(0, 8) : order.id}',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            StatusBadge(label: order.status, status: order.status),
          ],
        ),

        if (order.estimatedMinutes != null) ...[
          const SizedBox(height: 8),
          Text(
            'Estimated delivery: ${order.estimatedMinutes} min',
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Colors.black54,
                ),
          ),
        ],
      ],
    );
  }
}
