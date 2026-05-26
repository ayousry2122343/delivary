import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'providers/core_providers.dart';
import 'shell/main_shell.dart';
import 'features/auth/pages/login_page.dart';
import 'features/home/pages/home_page.dart';
import 'features/search/pages/search_page.dart';
import 'features/vendors/pages/vendors_page.dart';
import 'features/vendors/pages/vendor_detail_page.dart';
import 'features/cart/pages/cart_page.dart';
import 'features/checkout/pages/checkout_page.dart';
import 'features/orders/pages/orders_page.dart';
import 'features/orders/pages/order_detail_page.dart';
import 'features/tracking/pages/tracking_page.dart';
import 'features/profile/pages/profile_page.dart';
import 'features/profile/pages/addresses_page.dart';
import 'features/profile/pages/favorites_page.dart';
import 'features/notifications/pages/notifications_page.dart';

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
      GoRoute(path: '/login', builder: (_, __) => const LoginPage()),
      ShellRoute(
        builder: (_, __, child) => MainShell(child: child),
        routes: [
          GoRoute(path: '/home', builder: (_, __) => const HomePage()),
          GoRoute(path: '/orders', builder: (_, __) => const OrdersPage()),
          GoRoute(path: '/search', builder: (_, __) => const SearchPage()),
          GoRoute(path: '/profile', builder: (_, __) => const ProfilePage()),
        ],
      ),
      GoRoute(path: '/vendors', builder: (_, __) => const VendorsPage()),
      GoRoute(path: '/vendors/:slug', builder: (_, state) => VendorDetailPage(slug: state.pathParameters['slug']!)),
      GoRoute(path: '/cart', builder: (_, __) => const CartPage()),
      GoRoute(path: '/checkout', builder: (_, __) => const CheckoutPage()),
      GoRoute(path: '/orders/:id', builder: (_, state) => OrderDetailPage(orderId: state.pathParameters['id']!)),
      GoRoute(path: '/orders/:id/tracking', builder: (_, state) => TrackingPage.fromRouteState(state)),
      GoRoute(path: '/profile/addresses', builder: (_, __) => const AddressesPage()),
      GoRoute(path: '/profile/favorites', builder: (_, __) => const FavoritesPage()),
      GoRoute(path: '/notifications', builder: (_, __) => const NotificationsPage()),
    ],
  );
});
