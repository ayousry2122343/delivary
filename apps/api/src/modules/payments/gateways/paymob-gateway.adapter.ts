import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  PaymentGatewayAdapter,
  ChargeParams,
  PaymentResult,
  RefundParams,
  RefundResult,
} from './payment-gateway.interface';

@Injectable()
export class PaymobGatewayAdapter implements PaymentGatewayAdapter {
  readonly name = 'PAYMOB';
  private readonly logger = new Logger(PaymobGatewayAdapter.name);

  private readonly apiKey: string;
  private readonly merchantId: string;
  private readonly cardIntegrationId: string;
  private readonly iframeId: string;
  private readonly hmacSecret: string;
  private readonly baseUrl = 'https://accept.paymob.com/api';

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.getOrThrow('PAYMOB_API_KEY');
    this.merchantId = this.config.getOrThrow('PAYMOB_MERCHANT_ID');
    this.cardIntegrationId = this.config.getOrThrow('PAYMOB_CARD_INTEGRATION_ID');
    this.iframeId = this.config.getOrThrow('PAYMOB_IFRAME_ID');
    this.hmacSecret = this.config.getOrThrow('PAYMOB_HMAC_SECRET');
  }

  async getAuthToken(): Promise<string> {
    const response = await fetch(`${this.baseUrl}/auth/tokens`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: this.apiKey }),
    });
    const data = await response.json();
    return data.token;
  }

  async createPaymentKey(params: {
    authToken: string;
    amount: number;
    currency: string;
    orderId: string;
    integrationId: string;
  }): Promise<string> {
    const orderResponse = await fetch(`${this.baseUrl}/ecommerce/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.authToken}`,
      },
      body: JSON.stringify({
        auth_token: params.authToken,
        delivery_needed: 'true',
        amount_cents: Math.round(params.amount * 100),
        currency: params.currency,
        merchant_order_id: params.orderId,
        items: [],
      }),
    });
    const orderData = await orderResponse.json();

    const keyResponse = await fetch(`${this.baseUrl}/acceptance/payment_keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auth_token: params.authToken,
        amount_cents: Math.round(params.amount * 100),
        expiration: 3600,
        order_id: orderData.id,
        billing_data: {
          first_name: 'Customer', last_name: 'User',
          email: 'customer@delivary.app', phone_number: '+201000000000',
          apartment: 'NA', street: 'NA', building: 'NA',
          floor: 'NA', city: 'NA', country: 'EG',
          state: 'NA', shipping_method: 'NA', postal_code: 'NA',
        },
        currency: params.currency,
        integration_id: parseInt(params.integrationId),
      }),
    });
    const keyData = await keyResponse.json();
    return keyData.token;
  }

  async charge(params: ChargeParams): Promise<PaymentResult> {
    try {
      const authToken = await this.getAuthToken();
      const paymentKey = await this.createPaymentKey({
        authToken,
        amount: params.amount,
        currency: params.currency,
        orderId: params.orderId,
        integrationId: this.cardIntegrationId,
      });

      return {
        success: true,
        gatewayRef: paymentKey,
        gatewayResponse: {
          paymentKey,
          iframeUrl: `https://accept.paymob.com/api/acceptance/iframes/${this.iframeId}?payment_token=${paymentKey}`,
        },
      };
    } catch (error) {
      this.logger.error('Paymob charge failed', error);
      return {
        success: false,
        failureReason: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async refund(params: RefundParams): Promise<RefundResult> {
    try {
      const authToken = await this.getAuthToken();
      const response = await fetch(`${this.baseUrl}/acceptance/void_refund/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth_token: authToken,
          transaction_id: params.gatewayRef,
          amount_cents: Math.round(params.amount * 100),
        }),
      });
      const data = await response.json();

      return {
        success: data.success === true,
        gatewayRef: data.id?.toString(),
        failureReason: data.success ? undefined : 'Refund rejected by Paymob',
      };
    } catch (error) {
      return {
        success: false,
        failureReason: error instanceof Error ? error.message : 'Refund failed',
      };
    }
  }

  getIframeUrl(paymentKey: string): string {
    return `https://accept.paymob.com/api/acceptance/iframes/${this.iframeId}?payment_token=${paymentKey}`;
  }

  verifyHmac(data: Record<string, unknown>, receivedHmac: string): boolean {
    const crypto = require('crypto');
    const concatenated = [
      data['amount_cents'], data['created_at'], data['currency'],
      data['error_occured'], data['has_parent_transaction'], data['id'],
      data['integration_id'], data['is_3d_secure'], data['is_auth'],
      data['is_capture'], data['is_refunded'], data['is_standalone_payment'],
      data['is_voided'], data['order'], data['owner'], data['pending'],
      data['source_data_pan'], data['source_data_sub_type'],
      data['source_data_type'], data['success'],
    ].join('');

    const hash = crypto.createHmac('sha512', this.hmacSecret).update(concatenated).digest('hex');
    return hash === receivedHmac;
  }
}
