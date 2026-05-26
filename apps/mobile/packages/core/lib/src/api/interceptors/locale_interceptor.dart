import 'package:dio/dio.dart';

class LocaleInterceptor extends Interceptor {
  LocaleInterceptor(this._getLocale);
  final String Function() _getLocale;

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    options.headers['Accept-Language'] = _getLocale();
    handler.next(options);
  }
}
