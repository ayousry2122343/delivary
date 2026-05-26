import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:delivary_core/core.dart';
import 'package:delivary_ui/ui.dart';
import '../providers/profile_providers.dart';

class FavoritesPage extends ConsumerWidget {
  const FavoritesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final favorites = ref.watch(favoritesProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('My Favorites')),
      body: favorites.when(
        data: (list) => list.isEmpty
            ? const EmptyState(
                icon: Icons.favorite_border,
                title: 'No favorites yet',
              )
            : ListView.separated(
                padding: const EdgeInsets.symmetric(vertical: 8),
                itemCount: list.length,
                separatorBuilder: (_, __) => const Divider(height: 1),
                itemBuilder: (_, i) => _FavoriteVendorTile(
                  vendor: list[i],
                  onRemove: () => _removeFavorite(context, ref, list[i]),
                ),
              ),
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => EmptyState(
          icon: Icons.error_outline,
          title: 'Failed to load favorites',
          actionLabel: 'Retry',
          onAction: () => ref.invalidate(favoritesProvider),
        ),
      ),
    );
  }

  Future<void> _removeFavorite(BuildContext context, WidgetRef ref, Vendor vendor) async {
    try {
      await ref.read(customersApiProvider).removeFavorite(vendor.id);
      ref.invalidate(favoritesProvider);
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Failed to remove favorite')),
        );
      }
    }
  }
}

class _FavoriteVendorTile extends StatelessWidget {
  const _FavoriteVendorTile({required this.vendor, required this.onRemove});
  final Vendor vendor;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final isAr = Localizations.localeOf(context).languageCode == 'ar';

    return Dismissible(
      key: ValueKey(vendor.id),
      direction: DismissDirection.endToStart,
      background: Container(
        alignment: Alignment.centerRight,
        padding: const EdgeInsets.symmetric(horizontal: 20),
        color: DelivaryColors.error,
        child: const Icon(Icons.favorite_border, color: Colors.white),
      ),
      confirmDismiss: (_) async {
        onRemove();
        return false;
      },
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        onTap: () => context.push('/vendors/${vendor.slug}'),
        leading: ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: SizedBox(
            width: 56,
            height: 56,
            child: vendor.logoUrl != null
                ? CachedNetworkImage(
                    imageUrl: vendor.logoUrl!,
                    fit: BoxFit.cover,
                    errorWidget: (_, __, ___) => _placeholderIcon(),
                  )
                : _placeholderIcon(),
          ),
        ),
        title: Text(
          isAr ? vendor.nameAr : vendor.name,
          style: const TextStyle(fontWeight: FontWeight.w600),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        subtitle: Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Row(
            children: [
              StatusBadge(
                label: vendor.isOpen ? 'Open' : 'Closed',
                status: vendor.isOpen ? 'delivered' : 'cancelled',
              ),
              const SizedBox(width: 8),
              Text(
                vendor.type,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: DelivaryColors.textSecondary,
                    ),
              ),
              if (vendor.rating != null) ...[
                const SizedBox(width: 8),
                RatingStars(rating: vendor.rating!, size: 12),
                const SizedBox(width: 2),
                Text(
                  '${vendor.rating}',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
              if (vendor.deliveryTimeMin != null) ...[
                const SizedBox(width: 8),
                Text(
                  '${vendor.deliveryTimeMin} min',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: DelivaryColors.textSecondary,
                      ),
                ),
              ],
            ],
          ),
        ),
        trailing: IconButton(
          icon: const Icon(Icons.favorite, color: Colors.red),
          onPressed: onRemove,
          tooltip: 'Remove from favorites',
        ),
      ),
    );
  }

  Widget _placeholderIcon() => Container(
        color: DelivaryColors.primary.withAlpha(30),
        child: const Icon(Icons.store, color: DelivaryColors.primary),
      );
}
