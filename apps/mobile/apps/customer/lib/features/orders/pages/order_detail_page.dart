import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:delivary_core/core.dart';
import 'package:delivary_ui/ui.dart';
import '../../../l10n/app_localizations.dart';
import '../providers/orders_providers.dart';
import '../widgets/order_timeline.dart';

class OrderDetailPage extends ConsumerWidget {
  const OrderDetailPage({super.key, required this.orderId});
  final String orderId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final orderAsync = ref.watch(orderDetailProvider(orderId));

    return Scaffold(
      appBar: AppBar(title: Text(l10n.orderDetails)),
      body: orderAsync.when(
        data: (order) => _OrderDetailBody(order: order, ref: ref),
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => EmptyState(
          icon: Icons.error_outline,
          title: l10n.couldNotLoadOrder,
          actionLabel: l10n.retry,
          onAction: () => ref.invalidate(orderDetailProvider(orderId)),
        ),
      ),
    );
  }
}

class _OrderDetailBody extends ConsumerStatefulWidget {
  const _OrderDetailBody({required this.order, required this.ref});
  final Order order;
  final WidgetRef ref;

  @override
  ConsumerState<_OrderDetailBody> createState() => _OrderDetailBodyState();
}

class _OrderDetailBodyState extends ConsumerState<_OrderDetailBody> {
  bool _cancelling = false;

  Future<void> _cancelOrder() async {
    setState(() => _cancelling = true);
    try {
      await ref.read(ordersApiProvider).cancel(widget.order.id);
      ref.invalidate(orderDetailProvider(widget.order.id));
      ref.invalidate(activeOrdersProvider);
      ref.invalidate(pastOrdersProvider);
    } catch (e) {
      if (mounted) {
        final l10n = AppLocalizations.of(context);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.failedToCancelOrder)),
        );
      }
    } finally {
      if (mounted) setState(() => _cancelling = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final order = widget.order;
    final canTrack = order.status == 'pickedUp' || order.status == 'onTheWay';
    final canCancel = order.status == 'pending';

    return RefreshIndicator(
      onRefresh: () async => ref.invalidate(orderDetailProvider(order.id)),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // Vendor header
          Row(
            children: [
              CircleAvatar(
                radius: 24,
                backgroundColor: DelivaryColors.primary.withAlpha(30),
                backgroundImage: order.vendorLogo != null
                    ? NetworkImage(order.vendorLogo!)
                    : null,
                child: order.vendorLogo == null
                    ? const Icon(Icons.store, color: DelivaryColors.primary)
                    : null,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(order.vendorName,
                        style: Theme.of(context).textTheme.titleMedium),
                    Text('#${order.orderNumber}',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                              color: Theme.of(context).colorScheme.outline,
                            )),
                  ],
                ),
              ),
              StatusBadge(label: order.status, status: order.status),
            ],
          ),

          const SizedBox(height: 24),

          // Timeline
          Text(l10n.orderStatus, style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 12),
          OrderTimeline(status: order.status),

          if (order.estimatedMinutes != null && canTrack) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: DelivaryColors.primary.withAlpha(20),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Row(
                children: [
                  const Icon(Icons.access_time, size: 16,
                      color: DelivaryColors.primary),
                  const SizedBox(width: 8),
                  Text(
                    '${l10n.estimatedArrival}: ${l10n.minutes(order.estimatedMinutes!)}',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: DelivaryColors.primary,
                          fontWeight: FontWeight.w600,
                        ),
                  ),
                ],
              ),
            ),
          ],

          const SizedBox(height: 24),
          const Divider(),
          const SizedBox(height: 8),

          // Items
          Text(l10n.itemsLabel, style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 8),
          ...order.items.map((item) => _OrderItemRow(item: item)),

          const SizedBox(height: 8),
          const Divider(),
          const SizedBox(height: 8),

          // Price summary
          Text(l10n.summary, style: Theme.of(context).textTheme.titleSmall),
          const SizedBox(height: 12),
          _SummaryRow(label: l10n.subtotal, amount: order.subtotal),
          const SizedBox(height: 6),
          _SummaryRow(label: l10n.delivery, amount: order.deliveryFee),
          if (order.discount != null && order.discount! > 0) ...[
            const SizedBox(height: 6),
            _SummaryRow(
              label: l10n.discount,
              amount: -order.discount!,
              isDiscount: true,
            ),
          ],
          const SizedBox(height: 8),
          const Divider(),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(l10n.total, style: Theme.of(context).textTheme.titleMedium),
              PriceText(
                amount: order.total,
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ],
          ),

          // Delivery address
          if (order.deliveryAddress != null) ...[
            const SizedBox(height: 16),
            const Divider(),
            const SizedBox(height: 8),
            Text(l10n.deliveryAddress,
                style: Theme.of(context).textTheme.titleSmall),
            const SizedBox(height: 6),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.location_on_outlined,
                    size: 16,
                    color: Theme.of(context).colorScheme.outline),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    order.deliveryAddress!,
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ),
              ],
            ),
          ],

          const SizedBox(height: 24),

          // Action buttons
          if (canTrack)
            DelivaryButton(
              label: l10n.trackOrder,
              onPressed: () => context.push('/orders/${order.id}/tracking'),
            ),

          if (canCancel) ...[
            if (canTrack) const SizedBox(height: 12),
            DelivaryButton(
              label: l10n.cancelOrder,
              variant: DelivaryButtonVariant.outline,
              isLoading: _cancelling,
              onPressed: _cancelling ? null : _cancelOrder,
            ),
          ],

          const SizedBox(height: 16),
        ],
      ),
    );
  }
}

class _OrderItemRow extends StatelessWidget {
  const _OrderItemRow({required this.item});
  final OrderItem item;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 24,
            height: 24,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: DelivaryColors.primary.withAlpha(20),
              borderRadius: BorderRadius.circular(6),
            ),
            child: Text(
              '${item.quantity}',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: DelivaryColors.primary,
                    fontWeight: FontWeight.bold,
                  ),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(item.productName,
                    style: Theme.of(context).textTheme.bodyMedium),
                if (item.variantName != null)
                  Text(item.variantName!,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: Theme.of(context).colorScheme.outline,
                          )),
                if (item.modifiers != null && item.modifiers!.isNotEmpty)
                  Text(item.modifiers!.join(', '),
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: Theme.of(context).colorScheme.outline,
                          )),
              ],
            ),
          ),
          PriceText(
            amount: item.totalPrice,
            style: Theme.of(context).textTheme.bodyMedium,
          ),
        ],
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow({
    required this.label,
    required this.amount,
    this.isDiscount = false,
  });
  final String label;
  final double amount;
  final bool isDiscount;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: Theme.of(context).textTheme.bodyMedium),
        isDiscount
            ? Text(
                '-${amount.abs().toStringAsFixed(2)}',
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: DelivaryColors.success,
                      fontWeight: FontWeight.w600,
                    ),
              )
            : PriceText(
                amount: amount,
                style: Theme.of(context).textTheme.bodyMedium,
              ),
      ],
    );
  }
}
