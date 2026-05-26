import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';
import '../../../providers/core_providers.dart';

/// Provides a [NotificationsApi] instance backed by the shared [ApiClient].
final notificationsApiProvider = Provider<NotificationsApi>((ref) {
  return NotificationsApi(ref.read(apiClientProvider).dio);
});

/// Fetches the first page of notifications for the authenticated user.
/// Auto-disposes when no longer watched so that re-entering the screen
/// always triggers a fresh fetch.
final notificationsProvider =
    FutureProvider.autoDispose<List<AppNotification>>((ref) async {
  final api = ref.read(notificationsApiProvider);
  return api.list(page: 1, limit: 20);
});

/// Computes the number of unread notifications derived from
/// [notificationsProvider].  Returns 0 when the list is not yet loaded or
/// has errored.
final unreadCountProvider = Provider<int>((ref) {
  final notificationsAsync = ref.watch(notificationsProvider);
  return notificationsAsync.whenOrNull(
        data: (list) => list.where((n) => !n.isRead).length,
      ) ??
      0;
});
