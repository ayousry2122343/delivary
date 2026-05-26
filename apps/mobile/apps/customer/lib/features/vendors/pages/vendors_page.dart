import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_ui/ui.dart';
import '../providers/vendors_providers.dart';
import '../../home/widgets/vendor_card.dart';

class VendorsPage extends ConsumerStatefulWidget {
  const VendorsPage({super.key, this.type});
  final String? type;
  @override
  ConsumerState<VendorsPage> createState() => _VendorsPageState();
}

class _VendorsPageState extends ConsumerState<VendorsPage> {
  String? _selectedType;

  @override
  void initState() { super.initState(); _selectedType = widget.type; }

  @override
  Widget build(BuildContext context) {
    final vendors = ref.watch(vendorsListProvider((page: 1, type: _selectedType)));
    final types = ['restaurant', 'grocery', 'pharmacy', 'electronics'];

    return Scaffold(
      appBar: AppBar(title: const Text('Vendors')),
      body: Column(
        children: [
          SizedBox(height: 44, child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            children: [
              Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: FilterChip(label: const Text('All'), selected: _selectedType == null, onSelected: (_) => setState(() => _selectedType = null))),
              ...types.map((t) => Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: FilterChip(label: Text(t), selected: _selectedType == t, onSelected: (_) => setState(() => _selectedType = t)))),
            ],
          )),
          Expanded(child: vendors.when(
            data: (result) => ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: result.data.length,
              separatorBuilder: (_, __) => const SizedBox(height: 12),
              itemBuilder: (_, i) => VendorCard(vendor: result.data[i]),
            ),
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => EmptyState(icon: Icons.error_outline, title: 'Error loading vendors', actionLabel: 'Retry', onAction: () => ref.invalidate(vendorsListProvider((page: 1, type: _selectedType)))),
          )),
        ],
      ),
    );
  }
}
