import 'dart:async';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:delivary_core/core.dart';

class TrackingState {
  TrackingState({
    required this.driverLocation,
    required this.customerLocation,
    required this.vendorLocation,
    this.routePolyline,
    this.etaMinutes,
  });

  final LatLng driverLocation;
  final LatLng customerLocation;
  final LatLng vendorLocation;
  final List<LatLng>? routePolyline;
  final int? etaMinutes;
}

class TrackingController {
  TrackingController({
    required this.realtimeManager,
    required this.orderId,
    required this.customerLocation,
    required this.vendorLocation,
  });

  final RealtimeManager realtimeManager;
  final String orderId;
  final LatLng customerLocation;
  final LatLng vendorLocation;

  final _stateController = StreamController<TrackingState>.broadcast();
  Stream<TrackingState> get stateStream => _stateController.stream;

  StreamSubscription? _locationSub;
  StreamSubscription? _etaSub;
  LatLng? _lastDriverLocation;
  int? _lastEta;

  void start() {
    realtimeManager.subscribe(orderId);

    _locationSub = realtimeManager.driverLocation(orderId).listen((event) {
      _lastDriverLocation = LatLng(event.lat, event.lng);
      _emit();
    });

    _etaSub = realtimeManager.etaUpdates(orderId).listen((event) {
      _lastEta = event.etaMinutes;
      _emit();
    });
  }

  void _emit() {
    if (_lastDriverLocation == null) return;
    _stateController.add(TrackingState(
      driverLocation: _lastDriverLocation!,
      customerLocation: customerLocation,
      vendorLocation: vendorLocation,
      etaMinutes: _lastEta,
    ));
  }

  void dispose() {
    realtimeManager.unsubscribe(orderId);
    _locationSub?.cancel();
    _etaSub?.cancel();
    _stateController.close();
  }
}
