import 'package:freezed_annotation/freezed_annotation.dart';

part 'user.freezed.dart';
part 'user.g.dart';

@freezed
class User with _$User {
  const factory User({
    required String id,
    required String phone,
    String? email,
    String? name,
    String? avatarUrl,
    required String role,
    required String createdAt,
  }) = _User;

  factory User.fromJson(Map<String, dynamic> json) => _$UserFromJson(json);
}

@freezed
class TokenPair with _$TokenPair {
  const factory TokenPair({
    required String accessToken,
    required String refreshToken,
  }) = _TokenPair;

  factory TokenPair.fromJson(Map<String, dynamic> json) => _$TokenPairFromJson(json);
}

@freezed
class OtpResponse with _$OtpResponse {
  const factory OtpResponse({
    required String requestId,
    required int expiresIn,
  }) = _OtpResponse;

  factory OtpResponse.fromJson(Map<String, dynamic> json) => _$OtpResponseFromJson(json);
}
