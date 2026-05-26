import 'package:dio/dio.dart';
import '../../models/address.dart';
import '../../models/vendor.dart';

class CustomersApi {
  CustomersApi(this._dio);
  final Dio _dio;

  Future<List<Address>> getAddresses() async {
    final response = await _dio.get('/customers/me/addresses');
    return (response.data['data'] as List)
        .map((e) => Address.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<Address> createAddress({
    required String label,
    required String addressLine,
    required double latitude,
    required double longitude,
    String? apartment,
    String? floor,
    String? building,
    String? instructions,
    bool isDefault = false,
  }) async {
    final response = await _dio.post('/customers/me/addresses', data: {
      'label': label,
      'addressLine': addressLine,
      'latitude': latitude,
      'longitude': longitude,
      if (apartment != null) 'apartment': apartment,
      if (floor != null) 'floor': floor,
      if (building != null) 'building': building,
      if (instructions != null) 'instructions': instructions,
      'isDefault': isDefault,
    });
    return Address.fromJson(response.data['data']);
  }

  Future<Address> updateAddress(String id, Map<String, dynamic> data) async {
    final response = await _dio.patch('/customers/me/addresses/$id', data: data);
    return Address.fromJson(response.data['data']);
  }

  Future<void> deleteAddress(String id) async {
    await _dio.delete('/customers/me/addresses/$id');
  }

  Future<List<Vendor>> getFavorites() async {
    final response = await _dio.get('/customers/me/favorites');
    return (response.data['data'] as List)
        .map((e) => Vendor.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<void> addFavorite(String vendorId) async {
    await _dio.post('/customers/me/favorites', data: {'vendorId': vendorId});
  }

  Future<void> removeFavorite(String vendorId) async {
    await _dio.delete('/customers/me/favorites/$vendorId');
  }
}
