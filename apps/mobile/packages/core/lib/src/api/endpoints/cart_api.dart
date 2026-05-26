import 'package:dio/dio.dart';
import '../../models/cart.dart';

class CartApi {
  CartApi(this._dio);
  final Dio _dio;

  Future<Cart?> get() async {
    final response = await _dio.get('/cart');
    final data = response.data['data'];
    if (data == null) return null;
    return Cart.fromJson(data);
  }

  Future<Cart> addItem({
    required String productId,
    required int quantity,
    String? variantId,
    List<String>? modifierIds,
    String? notes,
  }) async {
    final response = await _dio.post('/cart/items', data: {
      'productId': productId,
      'quantity': quantity,
      if (variantId != null) 'variantId': variantId,
      if (modifierIds != null) 'modifierIds': modifierIds,
      if (notes != null) 'notes': notes,
    });
    return Cart.fromJson(response.data['data']);
  }

  Future<Cart> updateItem(String itemId, int quantity) async {
    final response = await _dio.patch('/cart/items/$itemId', data: {
      'quantity': quantity,
    });
    return Cart.fromJson(response.data['data']);
  }

  Future<Cart> removeItem(String itemId) async {
    final response = await _dio.delete('/cart/items/$itemId');
    return Cart.fromJson(response.data['data']);
  }

  Future<void> clear() async {
    await _dio.delete('/cart');
  }
}
