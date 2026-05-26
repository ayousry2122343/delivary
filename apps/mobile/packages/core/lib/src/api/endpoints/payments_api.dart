import 'package:dio/dio.dart';

class PaymentIntention {
  PaymentIntention({
    required this.transactionId,
    this.paymentKey,
    this.iframeUrl,
    this.referenceNumber,
    this.redirectUrl,
  });

  final String transactionId;
  final String? paymentKey;
  final String? iframeUrl;
  final String? referenceNumber;
  final String? redirectUrl;

  factory PaymentIntention.fromJson(Map<String, dynamic> json) =>
      PaymentIntention(
        transactionId: json['transactionId'],
        paymentKey: json['paymentKey'],
        iframeUrl: json['iframeUrl'],
        referenceNumber: json['referenceNumber'],
        redirectUrl: json['redirectUrl'],
      );
}

class PaymentsApi {
  PaymentsApi(this._dio);
  final Dio _dio;

  Future<PaymentIntention> createCardIntention({
    required String orderId,
    required double amount,
    required String currency,
  }) async {
    final response = await _dio.post('/payments/card/intention', data: {
      'orderId': orderId,
      'amount': amount,
      'currency': currency,
    });
    return PaymentIntention.fromJson(response.data['data']);
  }

  Future<PaymentIntention> createFawryIntention({
    required String orderId,
    required double amount,
  }) async {
    final response = await _dio.post('/payments/fawry/intention', data: {
      'orderId': orderId,
      'amount': amount,
    });
    return PaymentIntention.fromJson(response.data['data']);
  }

  Future<PaymentIntention> createWalletIntention({
    required String orderId,
    required double amount,
    required String walletPhone,
  }) async {
    final response = await _dio.post('/payments/wallet/intention', data: {
      'orderId': orderId,
      'amount': amount,
      'walletPhone': walletPhone,
    });
    return PaymentIntention.fromJson(response.data['data']);
  }

  Future<bool> verifyTransaction(String transactionId) async {
    final response = await _dio.get('/payments/verify/$transactionId');
    return response.data['data']['verified'] == true;
  }
}
