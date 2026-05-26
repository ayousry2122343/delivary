import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';
import '../../../providers/core_providers.dart';

final authApiProvider = Provider<AuthApi>((ref) {
  return AuthApi(ref.read(apiClientProvider).dio);
});

enum OtpStep { phone, verify }

class OtpState {
  const OtpState({this.step = OtpStep.phone, this.phone = '', this.requestId, this.isLoading = false, this.error});
  final OtpStep step;
  final String phone;
  final String? requestId;
  final bool isLoading;
  final String? error;

  OtpState copyWith({OtpStep? step, String? phone, String? requestId, bool? isLoading, String? error}) =>
      OtpState(step: step ?? this.step, phone: phone ?? this.phone, requestId: requestId ?? this.requestId, isLoading: isLoading ?? this.isLoading, error: error);
}

class OtpNotifier extends StateNotifier<OtpState> {
  OtpNotifier(this._ref) : super(const OtpState());
  final Ref _ref;

  Future<void> sendOtp(String phone) async {
    state = state.copyWith(isLoading: true, error: null, phone: phone);
    try {
      final api = _ref.read(authApiProvider);
      final result = await api.sendOtp(phone);
      state = state.copyWith(step: OtpStep.verify, requestId: result.requestId, isLoading: false);
    } catch (e) {
      state = state.copyWith(isLoading: false, error: e.toString());
    }
  }

  Future<void> verifyOtp(String code) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final api = _ref.read(authApiProvider);
      final tokens = await api.verifyOtp(state.phone, code);
      await _ref.read(authStateProvider.notifier).loginWithTokens(tokens);
    } catch (e) {
      state = state.copyWith(isLoading: false, error: e.toString());
    }
  }

  void reset() => state = const OtpState();
}

final otpProvider = StateNotifierProvider<OtpNotifier, OtpState>((ref) => OtpNotifier(ref));
