import 'package:dio/dio.dart';
import '../../models/vendor.dart';
import '../../models/product.dart';

class SearchResult {
  SearchResult({required this.vendors, required this.products});
  final List<Vendor> vendors;
  final List<Product> products;
}

class SearchApi {
  SearchApi(this._dio);
  final Dio _dio;

  Future<SearchResult> search(String query) async {
    final response = await _dio.get('/search', queryParameters: {'q': query});
    final data = response.data['data'];
    return SearchResult(
      vendors: (data['vendors'] as List? ?? [])
          .map((e) => Vendor.fromJson(e as Map<String, dynamic>))
          .toList(),
      products: (data['products'] as List? ?? [])
          .map((e) => Product.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}
