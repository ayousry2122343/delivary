import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_ui/ui.dart';
import '../providers/search_providers.dart';
import '../../home/widgets/vendor_card.dart';
import '../../vendors/widgets/product_tile.dart';
import '../../cart/providers/cart_providers.dart';
import '../../../l10n/app_localizations.dart';

class SearchPage extends ConsumerWidget {
  const SearchPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final results = ref.watch(searchResultsProvider);
    final query = ref.watch(searchQueryProvider);

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: DelivaryTextField(
            hint: l10n.searchPlaceholder,
            prefixIcon: const Icon(Icons.search),
            onChanged: (v) => ref.read(searchQueryProvider.notifier).state = v,
          ),
        ),
        Expanded(
          child: query.length < 2
              ? EmptyState(icon: Icons.search, title: l10n.searchPrompt)
              : results.when(
                  data: (r) {
                    if (r == null) return const SizedBox.shrink();
                    if (r.vendors.isEmpty && r.products.isEmpty) {
                      return EmptyState(icon: Icons.search_off, title: l10n.noResults);
                    }
                    return ListView(
                      children: [
                        if (r.vendors.isNotEmpty) ...[
                          Padding(padding: const EdgeInsets.all(16), child: Text(l10n.restaurantsSection, style: Theme.of(context).textTheme.titleMedium)),
                          ...r.vendors.map((v) => Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: VendorCard(vendor: v))),
                        ],
                        if (r.products.isNotEmpty) ...[
                          Padding(padding: const EdgeInsets.all(16), child: Text(l10n.productsSection, style: Theme.of(context).textTheme.titleMedium)),
                          ...r.products.map((p) => ProductTile(product: p, onAddToCart: () => ref.read(cartNotifierProvider.notifier).addItem(p.id))),
                        ],
                      ],
                    );
                  },
                  loading: () => const Center(child: CircularProgressIndicator()),
                  error: (_, __) => EmptyState(icon: Icons.error_outline, title: l10n.searchFailed),
                ),
        ),
      ],
    );
  }
}
