import 'package:freezed_annotation/freezed_annotation.dart';

part 'cart.freezed.dart';
part 'cart.g.dart';

@freezed
class Cart with _$Cart {
  const factory Cart({
    required String id,
    required String vendorId,
    required String vendorName,
    required List<CartItem> items,
    required double subtotal,
    required double deliveryFee,
    required double total,
    required int itemCount,
  }) = _Cart;

  factory Cart.fromJson(Map<String, dynamic> json) => _$CartFromJson(json);
}

@freezed
class CartItem with _$CartItem {
  const factory CartItem({
    required String id,
    required String productId,
    required String productName,
    String? productImage,
    required int quantity,
    required double unitPrice,
    required double totalPrice,
    String? variantId,
    String? variantName,
    List<String>? modifierIds,
    String? notes,
  }) = _CartItem;

  factory CartItem.fromJson(Map<String, dynamic> json) => _$CartItemFromJson(json);
}
