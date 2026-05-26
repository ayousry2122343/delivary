import 'package:geocoding/geocoding.dart';

class GeocodingService {
  Future<String?> reverseGeocode(double lat, double lng) async {
    try {
      final placemarks = await placemarkFromCoordinates(lat, lng);
      if (placemarks.isEmpty) return null;
      final p = placemarks.first;
      final parts = [p.street, p.subLocality, p.locality, p.country].where((s) => s != null && s.isNotEmpty);
      return parts.join(', ');
    } catch (_) {
      return null;
    }
  }

  Future<({double lat, double lng})?> geocodeAddress(String address) async {
    try {
      final locations = await locationFromAddress(address);
      if (locations.isEmpty) return null;
      return (lat: locations.first.latitude, lng: locations.first.longitude);
    } catch (_) {
      return null;
    }
  }
}
