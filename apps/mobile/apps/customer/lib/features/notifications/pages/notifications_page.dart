import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:delivary_core/core.dart';
import 'package:delivary_ui/ui.dart';
import '../../../l10n/app_localizations.dart';
import '../providers/notification_providers.dart';

class NotificationsPage extends ConsumerWidget {
  const NotificationsPage({super.key});

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  IconData _iconForType(String type) {
    switch (type) {
      case 'order':
        return Icons.receipt_long;
      case 'promotion':
        return Icons.local_offer;
      case 'delivery':
        return Icons.delivery_dining;
      default:
        return Icons.notifications;
    }
  }

  /// Returns a human-readable "time ago" string for an ISO-8601 date string.
  String _timeAgo(String isoDate) {
    final created = DateTime.tryParse(isoDate);
    if (created == null) return '';
    final diff = DateTime.now().difference(created);

    if (diff.inSeconds < 60) return 'Just now';
    if (diff.inMinutes < 60) {
      final m = diff.inMinutes;
      return '$m ${m == 1 ? 'min' : 'mins'} ago';
    }
    if (diff.inHours < 24) {
      final h = diff.inHours;
      return '$h ${h == 1 ? 'hour' : 'hours'} ago';
    }
    final d = diff.inDays;
    return '$d ${d == 1 ? 'day' : 'days'} ago';
  }

  /// Marks the notification as read via the API, invalidates the provider so
  /// the UI reflects the change, then navigates if the type warrants it.
  Future<void> _handleTap(
    BuildContext context,
    WidgetRef ref,
    AppNotification notification,
  ) async {
    // Mark as read (fire and forget — UI will refresh)
    if (!notification.isRead) {
      try {
        await ref
            .read(notificationsApiProvider)
            .markRead(notification.id);
      } catch (_) {
        // Swallow silently; the worst outcome is the dot stays visible
      }
      ref.invalidate(notificationsProvider);
    }

    // Type-based navigation
    if (!context.mounted) return;
    if (notification.type == 'order' || notification.type == 'delivery') {
      final orderId = notification.data?['orderId'] as String?;
      if (orderId != null && orderId.isNotEmpty) {
        context.push('/orders/$orderId');
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Build
  // ---------------------------------------------------------------------------

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final notificationsAsync = ref.watch(notificationsProvider);

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.notifications),
        actions: [
          TextButton(
            onPressed: () async {
              try {
                await ref
                    .read(notificationsApiProvider)
                    .markAllRead();
                ref.invalidate(notificationsProvider);
              } catch (_) {
                // Show a brief snackbar on failure
                if (context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text(l10n.couldNotMarkAllAsRead),
                    ),
                  );
                }
              }
            },
            child: Text(l10n.markAllRead),
          ),
        ],
      ),
      body: notificationsAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => EmptyState(
          icon: Icons.error_outline,
          title: l10n.error,
          subtitle: error.toString(),
          actionLabel: l10n.retry,
          onAction: () => ref.invalidate(notificationsProvider),
        ),
        data: (notifications) {
          if (notifications.isEmpty) {
            return EmptyState(
              icon: Icons.notifications_none_outlined,
              title: l10n.noNotificationsYet,
              subtitle: l10n.noNotificationsSubtitle,
            );
          }

          return RefreshIndicator(
            onRefresh: () async => ref.invalidate(notificationsProvider),
            child: ListView.separated(
              itemCount: notifications.length,
              separatorBuilder: (_, __) => const Divider(height: 1),
              itemBuilder: (context, index) {
                final notification = notifications[index];
                final isUnread = !notification.isRead;

                return ListTile(
                  tileColor: isUnread
                      ? Theme.of(context)
                          .colorScheme
                          .primaryContainer
                          .withOpacity(0.15)
                      : null,
                  leading: CircleAvatar(
                    backgroundColor: isUnread
                        ? Theme.of(context).colorScheme.primary
                        : Theme.of(context).colorScheme.surfaceContainerHighest,
                    foregroundColor: isUnread
                        ? Theme.of(context).colorScheme.onPrimary
                        : Theme.of(context).colorScheme.onSurfaceVariant,
                    child: Icon(_iconForType(notification.type)),
                  ),
                  title: Text(
                    notification.title,
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                          fontWeight:
                              isUnread ? FontWeight.bold : FontWeight.normal,
                        ),
                  ),
                  subtitle: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const SizedBox(height: 2),
                      Text(
                        notification.body,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        _timeAgo(notification.createdAt),
                        style: Theme.of(context).textTheme.labelSmall?.copyWith(
                              color: DelivaryColors.textSecondary,
                            ),
                      ),
                    ],
                  ),
                  isThreeLine: true,
                  onTap: () => _handleTap(context, ref, notification),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
