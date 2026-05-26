import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_ui/ui.dart';
import '../providers/auth_providers.dart';

class LoginPage extends ConsumerStatefulWidget {
  const LoginPage({super.key});
  @override
  ConsumerState<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends ConsumerState<LoginPage> {
  final _phoneController = TextEditingController();
  final _otpController = TextEditingController();

  @override
  void dispose() { _phoneController.dispose(); _otpController.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final otpState = ref.watch(otpProvider);

    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Spacer(),
              Icon(Icons.delivery_dining, size: 80, color: DelivaryColors.primary),
              const SizedBox(height: 16),
              Text('Welcome to Delivary', style: Theme.of(context).textTheme.headlineMedium, textAlign: TextAlign.center),
              const SizedBox(height: 48),
              if (otpState.step == OtpStep.phone) ...[
                DelivaryTextField(
                  controller: _phoneController,
                  label: 'Phone Number',
                  hint: '+20 1XX XXX XXXX',
                  keyboardType: TextInputType.phone,
                  textDirection: TextDirection.ltr,
                  prefixIcon: const Icon(Icons.phone_outlined),
                ),
                const SizedBox(height: 16),
                DelivaryButton(
                  label: 'Send Code',
                  isLoading: otpState.isLoading,
                  onPressed: () => ref.read(otpProvider.notifier).sendOtp(_phoneController.text.trim()),
                ),
              ] else ...[
                Text('Enter Verification Code', style: Theme.of(context).textTheme.titleMedium, textAlign: TextAlign.center),
                const SizedBox(height: 8),
                Text(otpState.phone, style: Theme.of(context).textTheme.bodyMedium, textAlign: TextAlign.center),
                const SizedBox(height: 16),
                DelivaryTextField(
                  controller: _otpController,
                  hint: '000000',
                  keyboardType: TextInputType.number,
                  textDirection: TextDirection.ltr,
                  autofocus: true,
                ),
                const SizedBox(height: 16),
                DelivaryButton(
                  label: 'Verify',
                  isLoading: otpState.isLoading,
                  onPressed: () => ref.read(otpProvider.notifier).verifyOtp(_otpController.text.trim()),
                ),
                const SizedBox(height: 8),
                DelivaryButton(
                  label: 'Resend Code',
                  variant: DelivaryButtonVariant.text,
                  onPressed: otpState.isLoading ? null : () => ref.read(otpProvider.notifier).sendOtp(otpState.phone),
                ),
              ],
              if (otpState.error != null) ...[
                const SizedBox(height: 12),
                Text(otpState.error!, style: TextStyle(color: DelivaryColors.error), textAlign: TextAlign.center),
              ],
              const Spacer(flex: 2),
            ],
          ),
        ),
      ),
    );
  }
}
