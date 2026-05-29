import 'dart:async';
import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import '../tracking/tracking_controller.dart';

class TrackingMapWidget extends StatefulWidget {
  const TrackingMapWidget({super.key, required this.trackingStream, this.initialCameraPosition});

  final Stream<TrackingState> trackingStream;
  final CameraPosition? initialCameraPosition;

  @override
  State<TrackingMapWidget> createState() => _TrackingMapWidgetState();
}

class _TrackingMapWidgetState extends State<TrackingMapWidget> {
  GoogleMapController? _mapController;
  StreamSubscription? _subscription;
  Set<Marker> _markers = {};
  Set<Polyline> _polylines = {};

  @override
  void initState() {
    super.initState();
    _subscription = widget.trackingStream.listen(_onTrackingUpdate);
  }

  void _onTrackingUpdate(TrackingState state) {
    setState(() {
      _markers = {
        Marker(
          markerId: const MarkerId('driver'),
          position: state.driverLocation,
          icon: BitmapDescriptor.defaultMarkerWithHue(BitmapDescriptor.hueOrange),
          infoWindow: InfoWindow(title: state.etaMinutes != null ? '${state.etaMinutes} min' : 'Driver'),
        ),
        Marker(
          markerId: const MarkerId('customer'),
          position: state.customerLocation,
          icon: BitmapDescriptor.defaultMarkerWithHue(BitmapDescriptor.hueGreen),
        ),
        Marker(
          markerId: const MarkerId('vendor'),
          position: state.vendorLocation,
          icon: BitmapDescriptor.defaultMarkerWithHue(BitmapDescriptor.hueRed),
        ),
      };

      if (state.routePolyline != null) {
        _polylines = {
          Polyline(
            polylineId: const PolylineId('route'),
            points: state.routePolyline!,
            color: const Color(0xFFE8B23A), // Souq Noor gold — branded tracking route
            width: 4,
          ),
        };
      }
    });
    _fitBounds(state);
  }

  void _fitBounds(TrackingState state) {
    if (_mapController == null) return;
    final lats = [state.driverLocation.latitude, state.customerLocation.latitude, state.vendorLocation.latitude];
    final lngs = [state.driverLocation.longitude, state.customerLocation.longitude, state.vendorLocation.longitude];

    final bounds = LatLngBounds(
      southwest: LatLng(lats.reduce((a, b) => a < b ? a : b), lngs.reduce((a, b) => a < b ? a : b)),
      northeast: LatLng(lats.reduce((a, b) => a > b ? a : b), lngs.reduce((a, b) => a > b ? a : b)),
    );
    _mapController!.animateCamera(CameraUpdate.newLatLngBounds(bounds, 60));
  }

  @override
  void dispose() {
    _subscription?.cancel();
    _mapController?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return GoogleMap(
      initialCameraPosition: widget.initialCameraPosition ?? const CameraPosition(target: LatLng(30.0444, 31.2357), zoom: 14),
      markers: _markers,
      polylines: _polylines,
      myLocationEnabled: false,
      zoomControlsEnabled: false,
      mapToolbarEnabled: false,
      onMapCreated: (controller) => _mapController = controller,
    );
  }
}
