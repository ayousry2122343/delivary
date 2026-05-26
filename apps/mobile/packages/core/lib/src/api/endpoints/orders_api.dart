import 'package:dio/dio.dart';
import '../../models/order.dart';

class OrdersApi {
  OrdersApi(this._dio);
  final Dio _dio;

  Future<Order> create({
    required String addressId,
    required String paymentMethod,
    String? promoCode,
    String? notes,
    String? paymentReference,
  }) async {
    final response = await _dio.post('/orders', data: {
      'addressId': addressId,
      'paymentMethod': paymentMethod,
      if (promoCode != null) 'promoCode': promoCode,
      if (notes != null) 'notes': notes,
      if (paymentReference != null) 'paymentReference': paymentReference,
    });
    return Order.fromJson(response.data['data']);
  }

  Future<({List<Order> data, int total})> listMine({
    int page = 1,
    int limit = 20,
    String? status,
  }) async {
    final response = await _dio.get('/orders/mine', queryParameters: {
      'page': page,
      'limit': limit,
      if (status != null) 'status': status,
    });
    final data = (response.data['data'] as List)
        .map((e) => Order.fromJson(e as Map<String, dynamic>))
        .toList();
    final total = response.data['meta']['total'] as int;
    return (data: data, total: total);
  }

  Future<Order> getById(String id) async {
    final response = await _dio.get('/orders/$id');
    return Order.fromJson(response.data['data']);
  }

  Future<Order> cancel(String id) async {
    final response = await _dio.patch('/orders/$id/cancel');
    return Order.fromJson(response.data['data']);
  }
}
