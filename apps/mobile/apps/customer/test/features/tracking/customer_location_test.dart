import 'package:flutter_test/flutter_test.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:delivary_customer/features/tracking/providers/customer_location.dart';

void main() {
  group('resolveCustomerLocation', () {
    test('returns the real coordinates when both lat and lng are present', () {
      expect(resolveCustomerLocation(31.5, 30.2), const LatLng(31.5, 30.2));
    });

    test('falls back to Cairo center when both coordinates are null', () {
      expect(resolveCustomerLocation(null, null), kCairoCenter);
    });

    test('falls back to Cairo center when only latitude is null', () {
      expect(resolveCustomerLocation(null, 30.2), kCairoCenter);
    });

    test('falls back to Cairo center when only longitude is null', () {
      expect(resolveCustomerLocation(31.5, null), kCairoCenter);
    });
  });
}
