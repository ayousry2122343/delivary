import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';
import '../../../providers/core_providers.dart';

final cartApiProvider = Provider<CartApi>((ref) => CartApi(ref.read(apiClientProvider).dio));

class CartNotifier extends StateNotifier<AsyncValue<Cart?>> {
  CartNotifier(this._ref) : super(const AsyncValue.loading()) { _load(); }
  final Ref _ref;

  CartApi get _api => _ref.read(cartApiProvider);

  Future<void> _load() async {
    try {
      final cart = await _api.get();
      state = AsyncValue.data(cart);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> addItem(String productId, {int quantity = 1, String? variantId}) async {
    try {
      final cart = await _api.addItem(productId: productId, quantity: quantity, variantId: variantId);
      state = AsyncValue.data(cart);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> updateItem(String itemId, int quantity) async {
    try {
      final cart = await _api.updateItem(itemId, quantity);
      state = AsyncValue.data(cart);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> removeItem(String itemId) async {
    try {
      final cart = await _api.removeItem(itemId);
      state = AsyncValue.data(cart);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> clear() async {
    try {
      await _api.clear();
      state = const AsyncValue.data(null);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  void refresh() => _load();
}

final cartNotifierProvider = StateNotifierProvider<CartNotifier, AsyncValue<Cart?>>((ref) => CartNotifier(ref));
final cartItemCountProvider = Provider<int>((ref) {
  final cart = ref.watch(cartNotifierProvider);
  return cart.valueOrNull?.itemCount ?? 0;
});
