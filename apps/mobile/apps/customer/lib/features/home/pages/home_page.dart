import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_ui/ui.dart';
import '../../../l10n/app_localizations.dart';
import '../providers/home_providers.dart';
import '../widgets/category_chips.dart';
import '../widgets/vendor_card.dart';

class HomePage extends ConsumerWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final categories = ref.watch(categoriesProvider);
    final vendors = ref.watch(featuredVendorsProvider);

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(featuredVendorsProvider);
        ref.invalidate(categoriesProvider);
      },
      child: ListView(
        children: [
          const SizedBox(height: 16),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text(l10n.allCategories, style: Theme.of(context).textTheme.titleLarge)),
          const SizedBox(height: 12),
          categories.when(
            data: (cats) => CategoryChips(categories: cats),
            loading: () => const SizedBox(height: 44, child: Center(child: CircularProgressIndicator())),
            error: (_, __) => const SizedBox.shrink(),
          ),
          const SizedBox(height: 24),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text(l10n.browseVendors, style: Theme.of(context).textTheme.titleLarge)),
          const SizedBox(height: 12),
          vendors.when(
            data: (list) => ListView.separated(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              padding: const EdgeInsets.symmetric(horizontal: 16),
              itemCount: list.length,
              separatorBuilder: (_, __) => const SizedBox(height: 12),
              itemBuilder: (_, i) => VendorCard(vendor: list[i]),
            ),
            loading: () => const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
            error: (e, _) => EmptyState(icon: Icons.error_outline, title: l10n.error, actionLabel: l10n.retry, onAction: () => ref.invalidate(featuredVendorsProvider)),
          ),
        ],
      ),
    );
  }
}
