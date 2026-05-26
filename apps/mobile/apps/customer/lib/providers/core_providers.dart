import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';

final appConfigProvider = Provider<AppConfig>((ref) => AppConfig.development());
final tokenStorageProvider = Provider<TokenStorage>((ref) => TokenStorage());

final preferencesProvider = Provider<PreferencesStorage>((ref) {
  throw UnimplementedError('Must be overridden in main');
});

final localeProvider = StateProvider<String>((ref) {
  return ref.read(preferencesProvider).locale;
});

final apiClientProvider = Provider<ApiClient>((ref) {
  final config = ref.read(appConfigProvider);
  final tokenStorage = ref.read(tokenStorageProvider);
  final locale = ref.watch(localeProvider);

  return ApiClient(
    config: config,
    tokenStorage: tokenStorage,
    getLocale: () => locale,
    onAuthExpired: () => ref.read(authStateProvider.notifier).logout(),
  );
});

final realtimeProvider = Provider<RealtimeManager>((ref) {
  final config = ref.read(appConfigProvider);
  final tokenStorage = ref.read(tokenStorageProvider);
  final manager = RealtimeManager(config: config, tokenStorage: tokenStorage);
  ref.onDispose(manager.dispose);
  return manager;
});

enum AuthStatus { unknown, authenticated, unauthenticated }

class AuthState {
  const AuthState({this.status = AuthStatus.unknown, this.user});
  final AuthStatus status;
  final User? user;
}

class AuthNotifier extends StateNotifier<AuthState> {
  AuthNotifier(this._ref) : super(const AuthState()) { _init(); }
  final Ref _ref;

  Future<void> _init() async {
    final token = await _ref.read(tokenStorageProvider).getAccessToken();
    if (token == null) {
      state = const AuthState(status: AuthStatus.unauthenticated);
      return;
    }
    try {
      final api = AuthApi(_ref.read(apiClientProvider).dio);
      final user = await api.getMe();
      state = AuthState(status: AuthStatus.authenticated, user: user);
    } catch (_) {
      state = const AuthState(status: AuthStatus.unauthenticated);
    }
  }

  Future<void> loginWithTokens(TokenPair tokens) async {
    await _ref.read(tokenStorageProvider).saveTokens(
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    );
    final api = AuthApi(_ref.read(apiClientProvider).dio);
    final user = await api.getMe();
    state = AuthState(status: AuthStatus.authenticated, user: user);
  }

  Future<void> logout() async {
    await _ref.read(tokenStorageProvider).clear();
    state = const AuthState(status: AuthStatus.unauthenticated);
  }
}

final authStateProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  return AuthNotifier(ref);
});
