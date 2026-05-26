import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:delivary_core/core.dart';
import 'package:delivary_ui/ui.dart';

class ProductTile extends StatelessWidget {
  const ProductTile({super.key, required this.product, required this.onAddToCart});
  final Product product;
  final VoidCallback onAddToCart;

  @override
  Widget build(BuildContext context) {
    final isAr = Localizations.localeOf(context).languageCode == 'ar';
    return ListTile(
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      leading: ClipRRect(
        borderRadius: BorderRadius.circular(8),
        child: SizedBox(
          width: 60, height: 60,
          child: product.imageUrl != null
              ? CachedNetworkImage(imageUrl: product.imageUrl!, fit: BoxFit.cover)
              : Container(color: DelivaryColors.border, child: const Icon(Icons.fastfood, size: 24)),
        ),
      ),
      title: Text(isAr ? product.nameAr : product.name, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: product.description != null ? Text(isAr ? (product.descriptionAr ?? '') : product.description!, maxLines: 2, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.bodySmall) : null,
      trailing: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          PriceText(amount: product.price, style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 4),
          SizedBox(height: 28, child: ElevatedButton(
            onPressed: product.isAvailable ? onAddToCart : null,
            style: ElevatedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 12), minimumSize: Size.zero),
            child: const Icon(Icons.add, size: 16),
          )),
        ],
      ),
    );
  }
}
