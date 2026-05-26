import 'dart:async';
import 'dart:convert';
import 'package:web_socket_channel/web_socket_channel.dart';
import '../config/app_config.dart';
import '../storage/token_storage.dart';
import 'events.dart';

class RealtimeManager {
  RealtimeManager({
    required this.config,
    required this.tokenStorage,
  });

  final AppConfig config;
  final TokenStorage tokenStorage;

  WebSocketChannel? _channel;
  Timer? _heartbeat;
  Timer? _reconnectTimer;
  int _reconnectAttempts = 0;
  bool _disposed = false;

  final _orderStatusController = StreamController<OrderStatusEvent>.broadcast();
  final _driverLocationController = StreamController<DriverLocationEvent>.broadcast();
  final _etaController = StreamController<EtaUpdateEvent>.broadcast();

  Stream<OrderStatusEvent> get orderStatusStream => _orderStatusController.stream;
  Stream<DriverLocationEvent> get driverLocationStream => _driverLocationController.stream;
  Stream<EtaUpdateEvent> get etaStream => _etaController.stream;

  Stream<OrderStatusEvent> orderStatus(String orderId) =>
      _orderStatusController.stream.where((e) => e.orderId == orderId);

  Stream<DriverLocationEvent> driverLocation(String orderId) =>
      _driverLocationController.stream.where((e) => e.orderId == orderId);

  Stream<EtaUpdateEvent> etaUpdates(String orderId) =>
      _etaController.stream.where((e) => e.orderId == orderId);

  Future<void> connect() async {
    if (_disposed) return;

    final token = await tokenStorage.getAccessToken();
    if (token == null) return;

    final uri = Uri.parse('${config.wsBaseUrl}/realtime?token=$token');
    _channel = WebSocketChannel.connect(uri);

    _channel!.stream.listen(
      _handleMessage,
      onError: (_) => _scheduleReconnect(),
      onDone: () => _scheduleReconnect(),
    );

    _reconnectAttempts = 0;
    _startHeartbeat();
  }

  void _handleMessage(dynamic raw) {
    final data = jsonDecode(raw as String) as Map<String, dynamic>;
    final event = data['event'] as String?;
    final payload = data['data'] as Map<String, dynamic>? ?? {};

    switch (event) {
      case 'order:status_changed':
        _orderStatusController.add(OrderStatusEvent.fromJson(payload));
      case 'order:driver_location':
        _driverLocationController.add(DriverLocationEvent.fromJson(payload));
      case 'order:eta_updated':
        _etaController.add(EtaUpdateEvent.fromJson(payload));
    }
  }

  void _startHeartbeat() {
    _heartbeat?.cancel();
    _heartbeat = Timer.periodic(const Duration(seconds: 30), (_) {
      _channel?.sink.add(jsonEncode({'event': 'ping'}));
    });
  }

  void _scheduleReconnect() {
    if (_disposed) return;
    _heartbeat?.cancel();

    final delay = Duration(seconds: (1 << _reconnectAttempts).clamp(1, 30));
    _reconnectAttempts++;

    _reconnectTimer?.cancel();
    _reconnectTimer = Timer(delay, connect);
  }

  void subscribe(String orderId) {
    _channel?.sink.add(jsonEncode({
      'event': 'subscribe',
      'data': {'orderId': orderId},
    }));
  }

  void unsubscribe(String orderId) {
    _channel?.sink.add(jsonEncode({
      'event': 'unsubscribe',
      'data': {'orderId': orderId},
    }));
  }

  void disconnect() {
    _heartbeat?.cancel();
    _reconnectTimer?.cancel();
    _channel?.sink.close();
    _channel = null;
  }

  void dispose() {
    _disposed = true;
    disconnect();
    _orderStatusController.close();
    _driverLocationController.close();
    _etaController.close();
  }
}
