import 'dart:io';
import 'package:dio/dio.dart';
import '../api_exceptions.dart';

class ErrorInterceptor extends Interceptor {
  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    if (err.type == DioExceptionType.connectionError ||
        err.type == DioExceptionType.connectionTimeout ||
        err.error is SocketException) {
      handler.reject(
        DioException(
          requestOptions: err.requestOptions,
          error: const NetworkException('No internet connection'),
          type: err.type,
        ),
      );
      return;
    }

    final response = err.response;
    if (response != null) {
      final data = response.data;
      final message = data is Map ? (data['message'] ?? 'Unknown error') : 'Unknown error';
      final errors = data is Map && data['errors'] is Map
          ? (data['errors'] as Map).map(
              (k, v) => MapEntry(k.toString(), (v as List).cast<String>()),
            )
          : null;

      handler.reject(
        DioException(
          requestOptions: err.requestOptions,
          response: response,
          error: ApiException(
            statusCode: response.statusCode ?? 500,
            message: message.toString(),
            errors: errors,
          ),
          type: err.type,
        ),
      );
      return;
    }

    handler.next(err);
  }
}
