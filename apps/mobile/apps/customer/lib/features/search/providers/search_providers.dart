import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';
import '../../../providers/core_providers.dart';

final searchApiProvider = Provider<SearchApi>((ref) => SearchApi(ref.read(apiClientProvider).dio));
final searchQueryProvider = StateProvider<String>((ref) => '');

final searchResultsProvider = FutureProvider.autoDispose<SearchResult?>((ref) async {
  final query = ref.watch(searchQueryProvider);
  if (query.length < 2) return null;
  await Future.delayed(const Duration(milliseconds: 300));
  if (ref.read(searchQueryProvider) != query) return null;
  return ref.read(searchApiProvider).search(query);
});
