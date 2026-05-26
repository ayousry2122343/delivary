import 'package:dio/dio.dart';
import '../../models/user.dart';

class AuthApi {
  AuthApi(this._dio);
  final Dio _dio;

  Future<OtpResponse> sendOtp(String phone) async {
    final response = await _dio.post('/auth/phone/send-otp', data: {'phone': phone});
    return OtpResponse.fromJson(response.data['data']);
  }

  Future<TokenPair> verifyOtp(String phone, String code) async {
    final response = await _dio.post('/auth/phone/verify-otp', data: {
      'phone': phone,
      'code': code,
    });
    return TokenPair.fromJson(response.data['data']);
  }

  Future<TokenPair> refresh(String refreshToken) async {
    final response = await _dio.post('/auth/refresh', data: {
      'refreshToken': refreshToken,
    });
    return TokenPair.fromJson(response.data['data']);
  }

  Future<User> getMe() async {
    final response = await _dio.get('/auth/me');
    return User.fromJson(response.data['data']);
  }

  Future<void> logout() async {
    await _dio.post('/auth/logout');
  }
}
