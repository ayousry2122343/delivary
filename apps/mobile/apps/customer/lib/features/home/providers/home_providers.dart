import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';
import '../../../providers/core_providers.dart';

final vendorsApiProvider = Provider<VendorsApi>((ref) {
  return VendorsApi(ref.read(apiClientProvider).dio);
});

final featuredVendorsProvider = FutureProvider.autoDispose<List<Vendor>>((ref) async {
  final api = ref.read(vendorsApiProvider);
  final result = await api.list(limit: 10);
  return result.data;
});

final categoriesProvider = FutureProvider.autoDispose<List<Category>>((ref) async {
  return [
    const Category(id: 'restaurant', name: 'Restaurants', nameAr: 'مطاعم', sortOrder: 1, iconUrl: null),
    const Category(id: 'grocery', name: 'Grocery', nameAr: 'بقالة', sortOrder: 2, iconUrl: null),
    const Category(id: 'pharmacy', name: 'Pharmacy', nameAr: 'صيدلية', sortOrder: 3, iconUrl: null),
    const Category(id: 'electronics', name: 'Electronics', nameAr: 'إلكترونيات', sortOrder: 4, iconUrl: null),
  ];
});
