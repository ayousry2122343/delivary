import 'package:freezed_annotation/freezed_annotation.dart';

part 'product.freezed.dart';
part 'product.g.dart';

@freezed
class Product with _$Product {
  const factory Product({
    required String id,
    required String name,
    required String nameAr,
    String? description,
    String? descriptionAr,
    required double price,
    double? compareAtPrice,
    String? imageUrl,
    required bool isAvailable,
    required String categoryId,
    List<ProductVariant>? variants,
    List<ProductModifier>? modifiers,
  }) = _Product;

  factory Product.fromJson(Map<String, dynamic> json) => _$ProductFromJson(json);
}

@freezed
class ProductVariant with _$ProductVariant {
  const factory ProductVariant({
    required String id,
    required String name,
    required String nameAr,
    required double price,
    required bool isAvailable,
  }) = _ProductVariant;

  factory ProductVariant.fromJson(Map<String, dynamic> json) => _$ProductVariantFromJson(json);
}

@freezed
class ProductModifier with _$ProductModifier {
  const factory ProductModifier({
    required String id,
    required String name,
    required String nameAr,
    required double price,
    required bool isRequired,
    required int maxSelections,
    required List<ModifierOption> options,
  }) = _ProductModifier;

  factory ProductModifier.fromJson(Map<String, dynamic> json) => _$ProductModifierFromJson(json);
}

@freezed
class ModifierOption with _$ModifierOption {
  const factory ModifierOption({
    required String id,
    required String name,
    required String nameAr,
    required double price,
  }) = _ModifierOption;

  factory ModifierOption.fromJson(Map<String, dynamic> json) => _$ModifierOptionFromJson(json);
}
