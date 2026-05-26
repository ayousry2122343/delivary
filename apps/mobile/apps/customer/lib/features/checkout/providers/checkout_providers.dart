import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';
import '../../../providers/core_providers.dart';

final customersApiProvider = Provider<CustomersApi>((ref) => CustomersApi(ref.read(apiClientProvider).dio));
final ordersApiProvider = Provider<OrdersApi>((ref) => OrdersApi(ref.read(apiClientProvider).dio));
final paymentsApiProvider = Provider<PaymentsApi>((ref) => PaymentsApi(ref.read(apiClientProvider).dio));
final addressesProvider = FutureProvider.autoDispose<List<Address>>((ref) async => ref.read(customersApiProvider).getAddresses());

final selectedAddressProvider = StateProvider<Address?>((ref) => null);
final selectedPaymentMethodProvider = StateProvider<String>((ref) => 'cod');
final promoCodeProvider = StateProvider<String>((ref) => '');

class CheckoutNotifier extends StateNotifier<AsyncValue<Order?>> {
  CheckoutNotifier(this._ref) : super(const AsyncValue.data(null));
  final Ref _ref;

  Future<void> placeOrder() async {
    final address = _ref.read(selectedAddressProvider);
    if (address == null) return;
    state = const AsyncValue.loading();
    try {
      final api = _ref.read(ordersApiProvider);
      final promo = _ref.read(promoCodeProvider);
      final order = await api.create(
        addressId: address.id,
        paymentMethod: _ref.read(selectedPaymentMethodProvider),
        promoCode: promo.isNotEmpty ? promo : null,
      );
      state = AsyncValue.data(order);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }
}

final checkoutNotifierProvider = StateNotifierProvider<CheckoutNotifier, AsyncValue<Order?>>((ref) => CheckoutNotifier(ref));
