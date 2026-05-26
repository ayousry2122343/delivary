import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:go_router/go_router.dart';
import 'package:delivary_core/core.dart';
import 'package:delivary_ui/ui.dart';

class VendorCard extends StatelessWidget {
  const VendorCard({super.key, required this.vendor});
  final Vendor vendor;

  @override
  Widget build(BuildContext context) {
    final isAr = Localizations.localeOf(context).languageCode == 'ar';

    return GestureDetector(
      onTap: () => context.push('/vendors/${vendor.slug}'),
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(
              aspectRatio: 16 / 9,
              child: vendor.coverUrl != null
                  ? CachedNetworkImage(imageUrl: vendor.coverUrl!, fit: BoxFit.cover)
                  : Container(color: DelivaryColors.primary.withAlpha(30), child: const Icon(Icons.store, size: 48)),
            ),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    Expanded(child: Text(isAr ? vendor.nameAr : vendor.name, style: Theme.of(context).textTheme.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis)),
                    if (vendor.rating != null) ...[RatingStars(rating: vendor.rating!, size: 14), const SizedBox(width: 4), Text('${vendor.rating}', style: Theme.of(context).textTheme.bodySmall)],
                  ]),
                  const SizedBox(height: 4),
                  Row(children: [
                    StatusBadge(label: vendor.isOpen ? 'Open' : 'Closed', status: vendor.isOpen ? 'delivered' : 'cancelled'),
                    const SizedBox(width: 8),
                    if (vendor.deliveryTimeMin != null) Text('${vendor.deliveryTimeMin} min', style: Theme.of(context).textTheme.bodySmall),
                    const Spacer(),
                    if (vendor.deliveryFee != null) PriceText(amount: vendor.deliveryFee!, style: Theme.of(context).textTheme.bodySmall),
                  ]),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
