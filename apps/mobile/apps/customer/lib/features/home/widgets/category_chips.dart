import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:delivary_core/core.dart';
import 'package:delivary_ui/ui.dart';

class CategoryChips extends StatelessWidget {
  const CategoryChips({super.key, required this.categories});
  final List<Category> categories;

  @override
  Widget build(BuildContext context) {
    final isAr = Localizations.localeOf(context).languageCode == 'ar';
    return SizedBox(
      height: 44,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        itemCount: categories.length,
        separatorBuilder: (_, __) => const SizedBox(width: 8),
        itemBuilder: (_, i) {
          final cat = categories[i];
          return ActionChip(
            label: Text(isAr ? cat.nameAr : cat.name),
            backgroundColor: DelivaryColors.primary.withAlpha(20),
            onPressed: () => context.push('/vendors?type=${cat.id}'),
          );
        },
      ),
    );
  }
}
