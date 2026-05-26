import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';
import 'package:delivary_maps/maps.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import '../../../providers/core_providers.dart';

// ---------------------------------------------------------------------------
// API provider (reuses the same pattern as checkout_providers.dart)
// ---------------------------------------------------------------------------

final _ordersApiProvider = Provider<OrdersApi>(
  (ref) => OrdersApi(ref.read(apiClientProvider).dio),
);

// ---------------------------------------------------------------------------
// trackingOrderProvider — fetches order details once per orderId
// ---------------------------------------------------------------------------

final trackingOrderProvider =
    FutureProvider.autoDispose.family<Order, String>((ref, orderId) async {
  final api = ref.read(_ordersApiProvider);
  return api.getById(orderId);
});

// ---------------------------------------------------------------------------
// trackingControllerProvider — wires RealtimeManager + TrackingController
// ---------------------------------------------------------------------------

/// Cairo city center used as fallback vendor location when the order does not
/// carry explicit vendor coordinates.
const _kCairoCenter = LatLng(30.0444, 31.2357);

final trackingControllerProvider =
    Provider.autoDispose.family<TrackingController, String>((ref, orderId) {
  final realtime = ref.read(realtimeProvider);

  // Resolve the customer's delivery location from the order (if already loaded).
  // We default to Cairo center so the controller can be created even while the
  // order future is still in-flight; the map will update once real data arrives.
  final orderAsync = ref.watch(trackingOrderProvider(orderId));
  final order = orderAsync.valueOrNull;

  final customerLocation = order != null
      ? LatLng(order.deliveryLat, order.deliveryLng)
      : _kCairoCenter;

  // Vendor location: fall back to Cairo center when not embedded in the order.
  final vendorLocation = _kCairoCenter;

  // Connect the WebSocket and subscribe before constructing the controller.
  realtime.connect().then((_) => realtime.subscribe(orderId));

  final controller = TrackingController(
    realtimeManager: realtime,
    orderId: orderId,
    customerLocation: customerLocation,
    vendorLocation: vendorLocation,
  );

  controller.start();

  ref.onDispose(() {
    controller.dispose();
    realtime.unsubscribe(orderId);
  });

  return controller;
});
