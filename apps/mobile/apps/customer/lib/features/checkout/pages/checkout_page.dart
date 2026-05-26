import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:delivary_ui/ui.dart';
import '../providers/checkout_providers.dart';
import '../widgets/payment_method_selector.dart';
import '../../cart/providers/cart_providers.dart';

class CheckoutPage extends ConsumerWidget {
  const CheckoutPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final addresses = ref.watch(addressesProvider);
    final selectedAddress = ref.watch(selectedAddressProvider);
    final paymentMethod = ref.watch(selectedPaymentMethodProvider);
    final checkoutState = ref.watch(checkoutNotifierProvider);
    final cart = ref.watch(cartNotifierProvider).valueOrNull;

    ref.listen(checkoutNotifierProvider, (_, next) {
      if (next.valueOrNull != null) {
        ref.read(cartNotifierProvider.notifier).refresh();
        context.go('/orders/${next.value!.id}');
      }
    });

    return Scaffold(
      appBar: AppBar(title: const Text('Checkout')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('Delivery Address', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          addresses.when(
            data: (list) => list.isEmpty
                ? DelivaryButton(label: 'Add Address', variant: DelivaryButtonVariant.outline, onPressed: () => context.push('/profile/addresses'))
                : Column(children: list.map((a) => RadioListTile<String>(
                    value: a.id,
                    groupValue: selectedAddress?.id,
                    onChanged: (_) => ref.read(selectedAddressProvider.notifier).state = a,
                    title: Text(a.label),
                    subtitle: Text(a.addressLine, maxLines: 1, overflow: TextOverflow.ellipsis),
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                  )).toList()),
            loading: () => const CircularProgressIndicator(),
            error: (_, __) => const Text('Error loading addresses'),
          ),
          const SizedBox(height: 24),
          PaymentMethodSelector(selected: paymentMethod, onChanged: (v) => ref.read(selectedPaymentMethodProvider.notifier).state = v),
          const SizedBox(height: 24),
          DelivaryTextField(label: 'Promo Code', hint: 'Enter code', onChanged: (v) => ref.read(promoCodeProvider.notifier).state = v, suffixIcon: const Icon(Icons.local_offer_outlined)),
          const SizedBox(height: 24),
          if (cart != null) ...[
            Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [const Text('Subtotal'), PriceText(amount: cart.subtotal)]),
            const SizedBox(height: 4),
            Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [const Text('Delivery'), PriceText(amount: cart.deliveryFee)]),
            const Divider(height: 16),
            Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text('Total', style: Theme.of(context).textTheme.titleMedium), PriceText(amount: cart.total, style: Theme.of(context).textTheme.titleMedium)]),
          ],
          const SizedBox(height: 24),
          DelivaryButton(
            label: 'Place Order',
            isLoading: checkoutState.isLoading,
            onPressed: selectedAddress == null ? null : () => ref.read(checkoutNotifierProvider.notifier).placeOrder(),
          ),
          if (checkoutState.hasError) ...[const SizedBox(height: 8), Text('Error placing order', style: TextStyle(color: DelivaryColors.error), textAlign: TextAlign.center)],
        ],
      ),
    );
  }
}
