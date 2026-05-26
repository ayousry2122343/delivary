import 'package:dio/dio.dart';
import '../../models/notification.dart';

class NotificationsApi {
  NotificationsApi(this._dio);
  final Dio _dio;

  Future<void> registerDevice({
    required String token,
    required String platform,
  }) async {
    await _dio.post('/notifications/devices', data: {
      'token': token,
      'platform': platform,
    });
  }

  Future<List<AppNotification>> list({int page = 1, int limit = 20}) async {
    final response = await _dio.get('/notifications', queryParameters: {
      'page': page,
      'limit': limit,
    });
    return (response.data['data'] as List)
        .map((e) => AppNotification.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<void> markRead(String id) async {
    await _dio.patch('/notifications/$id/read');
  }

  Future<void> markAllRead() async {
    await _dio.patch('/notifications/read-all');
  }
}
