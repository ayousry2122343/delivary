import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';
import '../../../providers/core_providers.dart';

final customersApiProvider = Provider<CustomersApi>(
  (ref) => CustomersApi(ref.read(apiClientProvider).dio),
);

final addressesProvider = FutureProvider.autoDispose<List<Address>>((ref) async {
  return ref.read(customersApiProvider).getAddresses();
});

final favoritesProvider = FutureProvider.autoDispose<List<Vendor>>((ref) async {
  return ref.read(customersApiProvider).getFavorites();
});
