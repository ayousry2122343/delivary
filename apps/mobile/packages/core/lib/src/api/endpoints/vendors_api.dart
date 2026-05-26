import 'package:dio/dio.dart';
import '../../models/vendor.dart';

class VendorsApi {
  VendorsApi(this._dio);
  final Dio _dio;

  Future<({List<Vendor> data, int total})> list({
    int page = 1,
    int limit = 20,
    String? type,
    String? search,
    String? zoneId,
  }) async {
    final response = await _dio.get('/vendors', queryParameters: {
      'page': page,
      'limit': limit,
      if (type != null) 'type': type,
      if (search != null) 'search': search,
      if (zoneId != null) 'zoneId': zoneId,
    });
    final data = (response.data['data'] as List)
        .map((e) => Vendor.fromJson(e as Map<String, dynamic>))
        .toList();
    final total = response.data['meta']['total'] as int;
    return (data: data, total: total);
  }

  Future<VendorDetail> getBySlug(String slug) async {
    final response = await _dio.get('/vendors/$slug');
    return VendorDetail.fromJson(response.data['data']);
  }
}
