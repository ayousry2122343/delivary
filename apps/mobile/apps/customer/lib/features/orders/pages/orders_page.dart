import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_ui/ui.dart';
import '../../../l10n/app_localizations.dart';
import '../providers/orders_providers.dart';
import '../widgets/order_card.dart';

class OrdersPage extends ConsumerWidget {
  const OrdersPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: Text(l10n.myOrders),
          bottom: TabBar(
            tabs: [
              Tab(text: l10n.activeOrders),
              Tab(text: l10n.pastOrders),
            ],
          ),
        ),
        body: TabBarView(
          children: [
            _OrdersList(
              asyncOrders: ref.watch(activeOrdersProvider),
              emptyMessage: l10n.noActiveOrders,
              emptyIcon: Icons.delivery_dining_outlined,
              onRefresh: () async => ref.invalidate(activeOrdersProvider),
            ),
            _OrdersList(
              asyncOrders: ref.watch(pastOrdersProvider),
              emptyMessage: l10n.noPastOrders,
              emptyIcon: Icons.history_outlined,
              onRefresh: () async => ref.invalidate(pastOrdersProvider),
            ),
          ],
        ),
      ),
    );
  }
}

class _OrdersList extends StatelessWidget {
  const _OrdersList({
    required this.asyncOrders,
    required this.emptyMessage,
    required this.emptyIcon,
    required this.onRefresh,
  });

  final AsyncValue asyncOrders;
  final String emptyMessage;
  final IconData emptyIcon;
  final Future<void> Function() onRefresh;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return asyncOrders.when(
      data: (orders) {
        if (orders.isEmpty) {
          return RefreshIndicator(
            onRefresh: onRefresh,
            child: ListView(
              children: [
                SizedBox(
                  height: MediaQuery.of(context).size.height * 0.5,
                  child: EmptyState(icon: emptyIcon, title: emptyMessage),
                ),
              ],
            ),
          );
        }
        return RefreshIndicator(
          onRefresh: onRefresh,
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            itemCount: orders.length,
            separatorBuilder: (_, __) => const SizedBox(height: 8),
            itemBuilder: (_, i) => OrderCard(order: orders[i]),
          ),
        );
      },
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (e, _) => Center(
        child: EmptyState(
          icon: Icons.error_outline,
          title: l10n.error,
          actionLabel: l10n.retry,
          onAction: onRefresh,
        ),
      ),
    );
  }
}
