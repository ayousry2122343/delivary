import 'package:dio/dio.dart';
import '../../models/review.dart';

class ReviewsApi {
  ReviewsApi(this._dio);
  final Dio _dio;

  Future<Review> create({
    required String orderId,
    required int rating,
    String? comment,
    String? targetType,
    String? targetId,
  }) async {
    final response = await _dio.post('/reviews', data: {
      'orderId': orderId,
      'rating': rating,
      if (comment != null) 'comment': comment,
      if (targetType != null) 'targetType': targetType,
      if (targetId != null) 'targetId': targetId,
    });
    return Review.fromJson(response.data['data']);
  }
}
