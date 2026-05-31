import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:delivary_core/core.dart';
import 'package:delivary_ui/ui.dart';
import 'package:delivary_maps/maps.dart';
import '../../../l10n/app_localizations.dart';
import '../providers/profile_providers.dart';

class AddressesPage extends ConsumerWidget {
  const AddressesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final addresses = ref.watch(addressesProvider);
    final l10n = AppLocalizations.of(context);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.myAddresses)),
      floatingActionButton: FloatingActionButton(
        onPressed: () => _showAddAddressSheet(context, ref),
        child: const Icon(Icons.add),
      ),
      body: addresses.when(
        data: (list) => list.isEmpty
            ? EmptyState(
                icon: Icons.location_off_outlined,
                title: l10n.noAddressesYet,
                actionLabel: l10n.addAddress,
                onAction: () => _showAddAddressSheet(context, ref),
              )
            : ListView.separated(
                padding: const EdgeInsets.only(bottom: 80),
                itemCount: list.length,
                separatorBuilder: (_, __) => const Divider(height: 1),
                itemBuilder: (_, i) => _AddressTile(
                  address: list[i],
                  onDelete: () => _deleteAddress(context, ref, list[i]),
                ),
              ),
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => EmptyState(
          icon: Icons.error_outline,
          title: l10n.failedToLoadAddresses,
          actionLabel: l10n.retry,
          onAction: () => ref.invalidate(addressesProvider),
        ),
      ),
    );
  }

  Future<void> _deleteAddress(BuildContext context, WidgetRef ref, Address address) async {
    final l10n = AppLocalizations.of(context);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.deleteAddress),
        content: Text(l10n.removeAddressConfirm(address.label)),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(l10n.cancel)),
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text(l10n.delete, style: const TextStyle(color: DelivaryColors.error)),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await ref.read(customersApiProvider).deleteAddress(address.id);
      ref.invalidate(addressesProvider);
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.failedToDeleteAddress)),
        );
      }
    }
  }

  Future<void> _showAddAddressSheet(BuildContext context, WidgetRef ref) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (_) => _AddAddressSheet(
        onSaved: () => ref.invalidate(addressesProvider),
        customersApi: ref.read(customersApiProvider),
      ),
    );
  }
}

class _AddressTile extends StatelessWidget {
  const _AddressTile({required this.address, required this.onDelete});
  final Address address;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Dismissible(
      key: ValueKey(address.id),
      direction: DismissDirection.endToStart,
      background: Container(
        alignment: Alignment.centerRight,
        padding: const EdgeInsets.symmetric(horizontal: 20),
        color: DelivaryColors.error,
        child: const Icon(Icons.delete_outline, color: Colors.white),
      ),
      confirmDismiss: (_) async {
        onDelete();
        return false;
      },
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        leading: const Icon(Icons.location_on_outlined, size: 28),
        title: Row(
          children: [
            Text(address.label, style: const TextStyle(fontWeight: FontWeight.bold)),
            if (address.isDefault) ...[
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: DelivaryColors.primary.withAlpha(25),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  l10n.defaultAddress,
                  style: const TextStyle(
                    fontSize: 11,
                    color: DelivaryColors.primary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ],
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const SizedBox(height: 2),
            Text(address.addressLine, maxLines: 2, overflow: TextOverflow.ellipsis),
            if (address.apartment != null || address.floor != null || address.building != null) ...[
              const SizedBox(height: 2),
              Text(
                [
                  if (address.building != null) l10n.buildingLabel(address.building!),
                  if (address.floor != null) l10n.floorLabel(address.floor!),
                  if (address.apartment != null) l10n.apartmentLabel(address.apartment!),
                ].join(' · '),
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: DelivaryColors.textSecondary,
                    ),
              ),
            ],
          ],
        ),
        trailing: IconButton(
          icon: const Icon(Icons.delete_outline),
          onPressed: onDelete,
          color: DelivaryColors.error,
        ),
      ),
    );
  }
}

class _AddAddressSheet extends StatefulWidget {
  const _AddAddressSheet({required this.onSaved, required this.customersApi});
  final VoidCallback onSaved;
  final CustomersApi customersApi;

  @override
  State<_AddAddressSheet> createState() => _AddAddressSheetState();
}

class _AddAddressSheetState extends State<_AddAddressSheet> {
  final _labelController = TextEditingController();
  AddressPickerResult? _pickerResult;
  bool _isSaving = false;
  String? _error;

  @override
  void dispose() {
    _labelController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final l10n = AppLocalizations.of(context);
    final label = _labelController.text.trim();
    final result = _pickerResult;

    if (label.isEmpty) {
      setState(() => _error = l10n.pleaseEnterLabel);
      return;
    }
    if (result == null) {
      setState(() => _error = l10n.pleasePickLocation);
      return;
    }

    setState(() { _isSaving = true; _error = null; });
    try {
      await widget.customersApi.createAddress(
        label: label,
        addressLine: result.address,
        latitude: result.latitude,
        longitude: result.longitude,
      );
      widget.onSaved();
      if (mounted) Navigator.of(context).pop();
    } catch (_) {
      setState(() { _isSaving = false; _error = l10n.failedToSaveAddress; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Padding(
      padding: EdgeInsets.only(
        left: 16,
        right: 16,
        top: 16,
        bottom: MediaQuery.of(context).viewInsets.bottom + 16,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Text(l10n.addNewAddress, style: Theme.of(context).textTheme.titleLarge),
              const Spacer(),
              IconButton(
                icon: const Icon(Icons.close),
                onPressed: () => Navigator.of(context).pop(),
              ),
            ],
          ),
          const SizedBox(height: 16),
          SizedBox(
            height: 280,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: AddressPickerWidget(
                onLocationSelected: (result) => setState(() => _pickerResult = result),
              ),
            ),
          ),
          if (_pickerResult != null) ...[
            const SizedBox(height: 8),
            Text(
              _pickerResult!.address,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: DelivaryColors.textSecondary,
                  ),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
          ],
          const SizedBox(height: 12),
          DelivaryTextField(
            controller: _labelController,
            label: l10n.addressLabel,
            hint: l10n.addressLabelHint,
            prefixIcon: const Icon(Icons.label_outline),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(_error!, style: TextStyle(color: DelivaryColors.error)),
          ],
          const SizedBox(height: 16),
          DelivaryButton(
            label: l10n.saveAddress,
            isLoading: _isSaving,
            onPressed: _save,
          ),
        ],
      ),
    );
  }
}
