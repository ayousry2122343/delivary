import 'package:google_maps_flutter/google_maps_flutter.dart';

/// Cairo city center — the fallback location used when an order has no (or
/// incomplete) delivery coordinates, or while the order is still loading.
const kCairoCenter = LatLng(30.0444, 31.2357);

/// Resolves the customer's delivery location from raw, possibly-null
/// coordinates.
///
/// `google_maps_flutter`'s [LatLng] requires non-nullable doubles, but an
/// `Order`'s `deliveryLat` / `deliveryLng` are nullable — the order may not
/// carry delivery coordinates yet. Returns [kCairoCenter] unless BOTH
/// coordinates are present, so a half-valid point is never plotted.
LatLng resolveCustomerLocation(double? lat, double? lng) {
  if (lat != null && lng != null) {
    return LatLng(lat, lng);
  }
  return kCairoCenter;
}
