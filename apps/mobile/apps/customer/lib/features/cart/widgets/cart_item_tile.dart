import 'package:flutter/material.dart';
import 'package:delivary_core/core.dart';
import 'package:delivary_ui/ui.dart';

class CartItemTile extends StatelessWidget {
  const CartItemTile({super.key, required this.item, required this.onQuantityChanged, required this.onRemove});
  final CartItem item;
  final ValueChanged<int> onQuantityChanged;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          children: [
            Expanded(child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(item.productName, style: Theme.of(context).textTheme.titleSmall),
                if (item.variantName != null) Text(item.variantName!, style: Theme.of(context).textTheme.bodySmall),
                const SizedBox(height: 4),
                PriceText(amount: item.totalPrice),
              ],
            )),
            Row(children: [
              IconButton(icon: const Icon(Icons.remove_circle_outline), onPressed: item.quantity > 1 ? () => onQuantityChanged(item.quantity - 1) : onRemove, iconSize: 20),
              Text('${item.quantity}', style: Theme.of(context).textTheme.titleSmall),
              IconButton(icon: const Icon(Icons.add_circle_outline), onPressed: () => onQuantityChanged(item.quantity + 1), iconSize: 20),
            ]),
          ],
        ),
      ),
    );
  }
}
