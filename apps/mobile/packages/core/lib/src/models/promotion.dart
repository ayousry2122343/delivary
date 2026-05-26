import 'package:freezed_annotation/freezed_annotation.dart';

part 'promotion.freezed.dart';
part 'promotion.g.dart';

@freezed
class Promotion with _$Promotion {
  const factory Promotion({
    required String id,
    required String code,
    required String type,
    required double value,
    double? minOrderAmount,
    double? maxDiscount,
    String? description,
    String? descriptionAr,
    required String expiresAt,
  }) = _Promotion;

  factory Promotion.fromJson(Map<String, dynamic> json) => _$PromotionFromJson(json);
}

@freezed
class PromoValidation with _$PromoValidation {
  const factory PromoValidation({
    required bool isValid,
    String? message,
    double? discountAmount,
  }) = _PromoValidation;

  factory PromoValidation.fromJson(Map<String, dynamic> json) => _$PromoValidationFromJson(json);
}
