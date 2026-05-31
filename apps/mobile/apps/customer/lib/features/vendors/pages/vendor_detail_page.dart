import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:delivary_ui/ui.dart';
import '../providers/vendors_providers.dart';
import '../widgets/product_tile.dart';
import '../../cart/providers/cart_providers.dart';
import '../../../l10n/app_localizations.dart';

class VendorDetailPage extends ConsumerWidget {
  const VendorDetailPage({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(vendorDetailProvider(slug));
    final isAr = Localizations.localeOf(context).languageCode == 'ar';
    final l10n = AppLocalizations.of(context);

    return Scaffold(
      body: detail.when(
        data: (d) => CustomScrollView(
          slivers: [
            SliverAppBar(
              expandedHeight: 200,
              pinned: true,
              flexibleSpace: FlexibleSpaceBar(
                title: Text(isAr ? d.vendor.nameAr : d.vendor.name),
                background: d.vendor.coverUrl != null
                    ? CachedNetworkImage(imageUrl: d.vendor.coverUrl!, fit: BoxFit.cover)
                    : Container(color: DelivaryColors.primary.withAlpha(30)),
              ),
            ),
            ...d.categories.map((cat) => SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 24, 16, 8),
                    child: Text(isAr ? cat.nameAr : cat.name, style: Theme.of(context).textTheme.titleLarge),
                  ),
                  ...cat.products.map((product) => ProductTile(
                    product: product,
                    onAddToCart: () => ref.read(cartNotifierProvider.notifier).addItem(product.id),
                  )),
                ],
              ),
            )),
            const SliverToBoxAdapter(child: SizedBox(height: 100)),
          ],
        ),
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: EmptyState(icon: Icons.error_outline, title: l10n.error, actionLabel: l10n.retry, onAction: () => ref.invalidate(vendorDetailProvider(slug)))),
      ),
      floatingActionButton: detail.whenOrNull(data: (d) => FloatingActionButton.extended(
        onPressed: () => context.push('/cart'),
        icon: const Icon(Icons.shopping_cart),
        label: Text(l10n.viewCart),
        backgroundColor: DelivaryColors.primary,
        foregroundColor: Colors.white,
      )),
    );
  }
}
