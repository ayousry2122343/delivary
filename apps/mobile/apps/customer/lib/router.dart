import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'providers/core_providers.dart';
import 'shell/main_shell.dart';
import 'features/tracking/pages/tracking_page.dart';
import 'features/orders/pages/orders_page.dart';
import 'features/orders/pages/order_detail_page.dart';
import 'features/profile/pages/profile_page.dart';
import 'features/profile/pages/addresses_page.dart';
import 'features/profile/pages/favorites_page.dart';

// Placeholder pages — will be replaced by real feature pages
class _PlaceholderPage extends StatelessWidget {
  const _PlaceholderPage(this.title);
  final String title;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title)),
    body: Center(child: Text(title)),
  );
}

final routerProvider = Provider<GoRouter>((ref) {
  final authState = ref.watch(authStateProvider);

  return GoRouter(
    initialLocation: '/home',
    redirect: (context, state) {
      final isAuth = authState.status == AuthStatus.authenticated;
      final isLoginRoute = state.matchedLocation == '/login';

      if (authState.status == AuthStatus.unknown) return null;
      if (!isAuth && !isLoginRoute) return '/login';
      if (isAuth && isLoginRoute) return '/home';
      return null;
    },
    routes: [
      GoRoute(path: '/login', builder: (_, __) => const _PlaceholderPage('Login')),
      ShellRoute(
        builder: (_, __, child) => MainShell(child: child),
        routes: [
          GoRoute(path: '/home', builder: (_, __) => const _PlaceholderPage('Home')),
          GoRoute(path: '/orders', builder: (_, __) => const OrdersPage()),
          GoRoute(path: '/search', builder: (_, __) => const _PlaceholderPage('Search')),
          GoRoute(path: '/profile', builder: (_, __) => const ProfilePage()),
        ],
      ),
      GoRoute(path: '/vendors', builder: (_, __) => const _PlaceholderPage('Vendors')),
      GoRoute(path: '/vendors/:slug', builder: (_, state) => _PlaceholderPage('Vendor ${state.pathParameters["slug"]}')),
      GoRoute(path: '/cart', builder: (_, __) => const _PlaceholderPage('Cart')),
      GoRoute(path: '/checkout', builder: (_, __) => const _PlaceholderPage('Checkout')),
      GoRoute(path: '/orders/:id', builder: (_, state) => OrderDetailPage(orderId: state.pathParameters['id']!)),
      GoRoute(path: '/orders/:id/tracking', builder: (_, state) => TrackingPage.fromRouteState(state)),
      GoRoute(path: '/profile/addresses', builder: (_, __) => const AddressesPage()),
      GoRoute(path: '/profile/favorites', builder: (_, __) => const FavoritesPage()),
      GoRoute(path: '/notifications', builder: (_, __) => const _PlaceholderPage('Notifications')),
    ],
  );
});
