import 'package:dio/dio.dart';
import '../../config/app_config.dart';

class TenantInterceptor extends Interceptor {
  TenantInterceptor(this._config);
  final AppConfig _config;

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    options.headers['X-Tenant-Slug'] = _config.tenantSlug;
    handler.next(options);
  }
}
