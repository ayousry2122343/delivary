import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:delivary_ui/ui.dart';
import '../../../l10n/app_localizations.dart';
import '../providers/cart_providers.dart';
import '../widgets/cart_item_tile.dart';

class CartPage extends ConsumerWidget {
  const CartPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final cartAsync = ref.watch(cartNotifierProvider);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.cart)),
      body: cartAsync.when(
        data: (cart) {
          if (cart == null || cart.items.isEmpty) {
            return EmptyState(icon: Icons.shopping_cart_outlined, title: l10n.cartEmpty);
          }
          return Column(children: [
            Expanded(child: ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: cart.items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (_, i) => CartItemTile(
                item: cart.items[i],
                onQuantityChanged: (q) => ref.read(cartNotifierProvider.notifier).updateItem(cart.items[i].id, q),
                onRemove: () => ref.read(cartNotifierProvider.notifier).removeItem(cart.items[i].id),
              ),
            )),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(color: Theme.of(context).cardColor, boxShadow: [BoxShadow(color: Colors.black.withAlpha(10), blurRadius: 8, offset: const Offset(0, -2))]),
              child: Column(children: [
                Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text(l10n.subtotal), PriceText(amount: cart.subtotal)]),
                const SizedBox(height: 4),
                Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text(l10n.delivery), PriceText(amount: cart.deliveryFee)]),
                const Divider(height: 16),
                Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text(l10n.total, style: Theme.of(context).textTheme.titleMedium), PriceText(amount: cart.total, style: Theme.of(context).textTheme.titleMedium)]),
                const SizedBox(height: 12),
                DelivaryButton(label: l10n.checkout, onPressed: () => context.push('/checkout')),
              ]),
            ),
          ]);
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => EmptyState(icon: Icons.error_outline, title: l10n.error, actionLabel: l10n.retry, onAction: () => ref.read(cartNotifierProvider.notifier).refresh()),
      ),
    );
  }
}
