import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:delivary_ui/ui.dart';
import '../../../providers/core_providers.dart';

class ProfilePage extends ConsumerWidget {
  const ProfilePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authStateProvider);
    final user = authState.user;
    final isAr = Localizations.localeOf(context).languageCode == 'ar';

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        // User info card
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 32,
                  backgroundColor: DelivaryColors.primary.withAlpha(30),
                  child: const Icon(Icons.person, size: 36, color: DelivaryColors.primary),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        user?.name ?? 'Guest',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      if (user?.phone != null) ...[
                        const SizedBox(height: 4),
                        Text(
                          user!.phone,
                          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                                color: DelivaryColors.textSecondary,
                              ),
                        ),
                      ],
                      if (user?.email != null) ...[
                        const SizedBox(height: 2),
                        Text(
                          user!.email!,
                          style: Theme.of(context).textTheme.bodySmall?.copyWith(
                                color: DelivaryColors.textSecondary,
                              ),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 24),
        // Menu items
        Text('Account', style: Theme.of(context).textTheme.labelLarge?.copyWith(color: DelivaryColors.textSecondary)),
        const SizedBox(height: 8),
        Card(
          child: Column(
            children: [
              ListTile(
                leading: const Icon(Icons.location_on_outlined),
                title: const Text('My Addresses'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/profile/addresses'),
              ),
              const Divider(height: 1, indent: 56),
              ListTile(
                leading: const Icon(Icons.favorite_border),
                title: const Text('My Favorites'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/profile/favorites'),
              ),
              const Divider(height: 1, indent: 56),
              ListTile(
                leading: const Icon(Icons.notifications_outlined),
                title: const Text('Notifications'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/notifications'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        Text('Preferences', style: Theme.of(context).textTheme.labelLarge?.copyWith(color: DelivaryColors.textSecondary)),
        const SizedBox(height: 8),
        Card(
          child: Column(
            children: [
              ListTile(
                leading: const Icon(Icons.language_outlined),
                title: const Text('Language'),
                trailing: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      isAr ? 'العربية' : 'English',
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                            color: DelivaryColors.textSecondary,
                          ),
                    ),
                    const SizedBox(width: 4),
                    const Icon(Icons.chevron_right),
                  ],
                ),
                onTap: () {
                  final newLocale = isAr ? 'en' : 'ar';
                  ref.read(localeProvider.notifier).state = newLocale;
                  ref.read(preferencesProvider).setLocale(newLocale);
                },
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        Text('Session', style: Theme.of(context).textTheme.labelLarge?.copyWith(color: DelivaryColors.textSecondary)),
        const SizedBox(height: 8),
        Card(
          child: ListTile(
            leading: Icon(Icons.logout, color: DelivaryColors.error),
            title: Text(
              'Logout',
              style: TextStyle(color: DelivaryColors.error),
            ),
            onTap: () => _confirmLogout(context, ref),
          ),
        ),
      ],
    );
  }

  void _confirmLogout(BuildContext context, WidgetRef ref) {
    showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Logout'),
        content: const Text('Are you sure you want to log out?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () {
              Navigator.of(dialogContext).pop();
              ref.read(authStateProvider.notifier).logout();
            },
            child: Text('Logout', style: TextStyle(color: DelivaryColors.error)),
          ),
        ],
      ),
    );
  }
}
