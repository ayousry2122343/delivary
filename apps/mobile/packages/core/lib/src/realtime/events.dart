import 'package:freezed_annotation/freezed_annotation.dart';

part 'events.freezed.dart';
part 'events.g.dart';

@freezed
class OrderStatusEvent with _$OrderStatusEvent {
  const factory OrderStatusEvent({
    required String orderId,
    required String status,
    required String timestamp,
  }) = _OrderStatusEvent;

  factory OrderStatusEvent.fromJson(Map<String, dynamic> json) =>
      _$OrderStatusEventFromJson(json);
}

@freezed
class DriverLocationEvent with _$DriverLocationEvent {
  const factory DriverLocationEvent({
    required String orderId,
    required double lat,
    required double lng,
    double? heading,
    double? speed,
  }) = _DriverLocationEvent;

  factory DriverLocationEvent.fromJson(Map<String, dynamic> json) =>
      _$DriverLocationEventFromJson(json);
}

@freezed
class EtaUpdateEvent with _$EtaUpdateEvent {
  const factory EtaUpdateEvent({
    required String orderId,
    required int etaMinutes,
  }) = _EtaUpdateEvent;

  factory EtaUpdateEvent.fromJson(Map<String, dynamic> json) =>
      _$EtaUpdateEventFromJson(json);
}
