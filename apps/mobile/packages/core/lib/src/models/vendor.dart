import 'package:freezed_annotation/freezed_annotation.dart';
import 'product.dart';

part 'vendor.freezed.dart';
part 'vendor.g.dart';

@freezed
class Vendor with _$Vendor {
  const factory Vendor({
    required String id,
    required String name,
    required String nameAr,
    required String slug,
    required String type,
    String? logoUrl,
    String? coverUrl,
    String? description,
    String? descriptionAr,
    double? rating,
    int? reviewCount,
    int? deliveryTimeMin,
    double? deliveryFee,
    double? minOrderAmount,
    required bool isOpen,
    String? address,
    double? latitude,
    double? longitude,
  }) = _Vendor;

  factory Vendor.fromJson(Map<String, dynamic> json) => _$VendorFromJson(json);
}

@freezed
class VendorDetail with _$VendorDetail {
  const factory VendorDetail({
    required Vendor vendor,
    required List<MenuCategory> categories,
  }) = _VendorDetail;

  factory VendorDetail.fromJson(Map<String, dynamic> json) => _$VendorDetailFromJson(json);
}

@freezed
class MenuCategory with _$MenuCategory {
  const factory MenuCategory({
    required String id,
    required String name,
    required String nameAr,
    required int sortOrder,
    required List<Product> products,
  }) = _MenuCategory;

  factory MenuCategory.fromJson(Map<String, dynamic> json) => _$MenuCategoryFromJson(json);
}
