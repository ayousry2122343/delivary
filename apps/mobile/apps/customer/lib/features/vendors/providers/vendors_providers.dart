import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';
import '../../../providers/core_providers.dart';

final vendorsListApiProvider = Provider<VendorsApi>((ref) => VendorsApi(ref.read(apiClientProvider).dio));

final vendorsListProvider = FutureProvider.autoDispose.family<({List<Vendor> data, int total}), ({int page, String? type})>((ref, params) async {
  final api = ref.read(vendorsListApiProvider);
  return api.list(page: params.page, limit: 20, type: params.type);
});

final vendorDetailProvider = FutureProvider.autoDispose.family<VendorDetail, String>((ref, slug) async {
  final api = ref.read(vendorsListApiProvider);
  return api.getBySlug(slug);
});
