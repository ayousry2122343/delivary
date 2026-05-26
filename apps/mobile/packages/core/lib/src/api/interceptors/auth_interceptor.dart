import 'package:dio/dio.dart';
import '../../storage/token_storage.dart';

class AuthInterceptor extends QueuedInterceptor {
  AuthInterceptor({
    required this.tokenStorage,
    required this.onRefreshFailed,
  });

  final TokenStorage tokenStorage;
  final void Function() onRefreshFailed;
  Dio? _refreshDio;

  void setRefreshDio(Dio dio) => _refreshDio = dio;

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    final token = await tokenStorage.getAccessToken();
    if (token != null) {
      options.headers['Authorization'] = 'Bearer $token';
    }
    handler.next(options);
  }

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) async {
    if (err.response?.statusCode != 401 || _refreshDio == null) {
      handler.next(err);
      return;
    }

    final refreshToken = await tokenStorage.getRefreshToken();
    if (refreshToken == null) {
      onRefreshFailed();
      handler.next(err);
      return;
    }

    try {
      final response = await _refreshDio!.post(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
      );
      final newAccess = response.data['data']['accessToken'] as String;
      final newRefresh = response.data['data']['refreshToken'] as String;

      await tokenStorage.saveTokens(accessToken: newAccess, refreshToken: newRefresh);

      final options = err.requestOptions;
      options.headers['Authorization'] = 'Bearer $newAccess';
      final retryResponse = await _refreshDio!.fetch(options);
      handler.resolve(retryResponse);
    } on DioException {
      await tokenStorage.clear();
      onRefreshFailed();
      handler.next(err);
    }
  }
}
