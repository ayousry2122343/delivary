import 'dart:async';
import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:geolocator/geolocator.dart';
import '../geocoding/geocoding_service.dart';

class AddressPickerResult {
  AddressPickerResult({required this.latitude, required this.longitude, required this.address});
  final double latitude;
  final double longitude;
  final String address;
}

class AddressPickerWidget extends StatefulWidget {
  const AddressPickerWidget({super.key, this.initialLocation, required this.onLocationSelected});

  final LatLng? initialLocation;
  final ValueChanged<AddressPickerResult> onLocationSelected;

  @override
  State<AddressPickerWidget> createState() => _AddressPickerWidgetState();
}

class _AddressPickerWidgetState extends State<AddressPickerWidget> {
  GoogleMapController? _mapController;
  LatLng _center = const LatLng(30.0444, 31.2357);
  String _address = '';
  bool _isLoading = false;
  Timer? _debounce;
  final _geocoding = GeocodingService();

  @override
  void initState() {
    super.initState();
    if (widget.initialLocation != null) _center = widget.initialLocation!;
  }

  Future<void> _onCameraIdle() async {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 500), () async {
      setState(() => _isLoading = true);
      final address = await _geocoding.reverseGeocode(_center.latitude, _center.longitude);
      setState(() { _address = address ?? ''; _isLoading = false; });
      widget.onLocationSelected(AddressPickerResult(
        latitude: _center.latitude, longitude: _center.longitude, address: _address,
      ));
    });
  }

  Future<void> _goToCurrentLocation() async {
    final permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) await Geolocator.requestPermission();
    final position = await Geolocator.getCurrentPosition();
    _mapController?.animateCamera(CameraUpdate.newLatLng(LatLng(position.latitude, position.longitude)));
  }

  @override
  void dispose() { _debounce?.cancel(); _mapController?.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        GoogleMap(
          initialCameraPosition: CameraPosition(target: _center, zoom: 16),
          onMapCreated: (c) => _mapController = c,
          onCameraMove: (pos) => _center = pos.target,
          onCameraIdle: _onCameraIdle,
          myLocationEnabled: true,
          myLocationButtonEnabled: false,
          zoomControlsEnabled: false,
        ),
        const Center(child: Padding(
          padding: EdgeInsets.only(bottom: 36),
          child: Icon(Icons.location_pin, size: 48, color: Color(0xFFFF5E1F)),
        )),
        Positioned(
          bottom: 16, left: 16, right: 16,
          child: Card(child: Padding(
            padding: const EdgeInsets.all(12),
            child: _isLoading ? const LinearProgressIndicator() : Text(_address, maxLines: 2, overflow: TextOverflow.ellipsis),
          )),
        ),
        Positioned(
          bottom: 90, right: 16,
          child: FloatingActionButton.small(onPressed: _goToCurrentLocation, child: const Icon(Icons.my_location)),
        ),
      ],
    );
  }
}
