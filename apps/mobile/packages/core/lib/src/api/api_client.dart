import 'package:dio/dio.dart';
import '../config/app_config.dart';
import '../storage/token_storage.dart';
import 'interceptors/auth_interceptor.dart';
import 'interceptors/tenant_interceptor.dart';
import 'interceptors/locale_interceptor.dart';
import 'interceptors/error_interceptor.dart';

class ApiClient {
  ApiClient({
    required AppConfig config,
    required TokenStorage tokenStorage,
    required String Function() getLocale,
    required void Function() onAuthExpired,
  }) {
    _dio = Dio(BaseOptions(
      baseUrl: config.apiBaseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 30),
      headers: {'Content-Type': 'application/json'},
    ));

    final authInterceptor = AuthInterceptor(
      tokenStorage: tokenStorage,
      onRefreshFailed: onAuthExpired,
    );

    final refreshDio = Dio(BaseOptions(
      baseUrl: config.apiBaseUrl,
      headers: {'Content-Type': 'application/json'},
    ));
    refreshDio.interceptors.add(TenantInterceptor(config));
    authInterceptor.setRefreshDio(refreshDio);

    _dio.interceptors.addAll([
      TenantInterceptor(config),
      authInterceptor,
      LocaleInterceptor(getLocale),
      ErrorInterceptor(),
    ]);
  }

  late final Dio _dio;
  Dio get dio => _dio;
}
