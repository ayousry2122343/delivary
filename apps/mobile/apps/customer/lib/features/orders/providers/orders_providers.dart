import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';
import '../../../providers/core_providers.dart';

final ordersApiProvider = Provider<OrdersApi>(
  (ref) => OrdersApi(ref.read(apiClientProvider).dio),
);

final activeOrdersProvider = FutureProvider.autoDispose<List<Order>>((ref) async {
  final api = ref.read(ordersApiProvider);
  const activeStatuses = [
    'pending',
    'confirmed',
    'preparing',
    'ready',
    'pickedUp',
    'onTheWay',
  ];
  final futures = activeStatuses.map((s) => api.listMine(limit: 50, status: s));
  final results = await Future.wait(futures);
  final all = results.expand((r) => r.data).toList()
    ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
  return all;
});

final pastOrdersProvider = FutureProvider.autoDispose<List<Order>>((ref) async {
  final api = ref.read(ordersApiProvider);
  final results = await Future.wait([
    api.listMine(limit: 50, status: 'delivered'),
    api.listMine(limit: 50, status: 'cancelled'),
  ]);
  final all = results.expand((r) => r.data).toList()
    ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
  return all;
});

final orderDetailProvider =
    FutureProvider.autoDispose.family<Order, String>((ref, id) async {
  return ref.read(ordersApiProvider).getById(id);
});
