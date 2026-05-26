import 'package:flutter/material.dart';
import 'package:delivary_ui/ui.dart';

class PaymentMethodSelector extends StatelessWidget {
  const PaymentMethodSelector({super.key, required this.selected, required this.onChanged});
  final String selected;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final methods = [
      ('cod', 'Cash on Delivery', Icons.money),
      ('card', 'Card (Visa/MC)', Icons.credit_card),
      ('fawry', 'Fawry', Icons.store),
      ('wallet', 'Mobile Wallet', Icons.account_balance_wallet),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Payment Method', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 8),
        ...methods.map((m) => RadioListTile<String>(
          value: m.$1,
          groupValue: selected,
          onChanged: (v) => onChanged(v!),
          title: Text(m.$2),
          secondary: Icon(m.$3, color: selected == m.$1 ? DelivaryColors.primary : null),
          dense: true,
          contentPadding: EdgeInsets.zero,
        )),
      ],
    );
  }
}
