import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_ui/ui.dart';
import '../providers/search_providers.dart';
import '../../home/widgets/vendor_card.dart';
import '../../vendors/widgets/product_tile.dart';
import '../../cart/providers/cart_providers.dart';

class SearchPage extends ConsumerWidget {
  const SearchPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final results = ref.watch(searchResultsProvider);
    final query = ref.watch(searchQueryProvider);

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: DelivaryTextField(
            hint: 'Search restaurants and dishes...',
            prefixIcon: const Icon(Icons.search),
            onChanged: (v) => ref.read(searchQueryProvider.notifier).state = v,
          ),
        ),
        Expanded(
          child: query.length < 2
              ? const EmptyState(icon: Icons.search, title: 'Search for restaurants or dishes')
              : results.when(
                  data: (r) {
                    if (r == null) return const SizedBox.shrink();
                    if (r.vendors.isEmpty && r.products.isEmpty) {
                      return const EmptyState(icon: Icons.search_off, title: 'No results found');
                    }
                    return ListView(
                      children: [
                        if (r.vendors.isNotEmpty) ...[
                          Padding(padding: const EdgeInsets.all(16), child: Text('Restaurants', style: Theme.of(context).textTheme.titleMedium)),
                          ...r.vendors.map((v) => Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: VendorCard(vendor: v))),
                        ],
                        if (r.products.isNotEmpty) ...[
                          Padding(padding: const EdgeInsets.all(16), child: Text('Products', style: Theme.of(context).textTheme.titleMedium)),
                          ...r.products.map((p) => ProductTile(product: p, onAddToCart: () => ref.read(cartNotifierProvider.notifier).addItem(p.id))),
                        ],
                      ],
                    );
                  },
                  loading: () => const Center(child: CircularProgressIndicator()),
                  error: (_, __) => const EmptyState(icon: Icons.error_outline, title: 'Search failed'),
                ),
        ),
      ],
    );
  }
}
