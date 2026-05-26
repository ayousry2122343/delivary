import 'package:freezed_annotation/freezed_annotation.dart';

part 'order.freezed.dart';
part 'order.g.dart';

@freezed
class Order with _$Order {
  const factory Order({
    required String id,
    required String orderNumber,
    required String status,
    required String vendorId,
    required String vendorName,
    String? vendorLogo,
    required List<OrderItem> items,
    required double subtotal,
    required double deliveryFee,
    double? discount,
    required double total,
    required String currency,
    required String paymentMethod,
    String? paymentStatus,
    String? driverId,
    String? driverName,
    String? driverPhone,
    String? deliveryAddressId,
    String? deliveryAddress,
    double? deliveryLat,
    double? deliveryLng,
    String? notes,
    String? promoCode,
    int? estimatedMinutes,
    required String createdAt,
    String? confirmedAt,
    String? deliveredAt,
  }) = _Order;

  factory Order.fromJson(Map<String, dynamic> json) => _$OrderFromJson(json);
}

@freezed
class OrderItem with _$OrderItem {
  const factory OrderItem({
    required String id,
    required String productName,
    required int quantity,
    required double unitPrice,
    required double totalPrice,
    String? variantName,
    List<String>? modifiers,
  }) = _OrderItem;

  factory OrderItem.fromJson(Map<String, dynamic> json) => _$OrderItemFromJson(json);
}
