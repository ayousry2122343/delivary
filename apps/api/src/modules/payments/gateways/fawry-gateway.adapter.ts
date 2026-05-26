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
export class FawryGatewayAdapter implements PaymentGatewayAdapter {
  readonly name = 'FAWRY';
  private readonly logger = new Logger(FawryGatewayAdapter.name);
  private readonly integrationId: string;
  private readonly apiKey: string;
  private readonly baseUrl = 'https://accept.paymob.com/api';

  constructor(private readonly config: ConfigService) {
    this.integrationId = this.config.getOrThrow('PAYMOB_FAWRY_INTEGRATION_ID');
    this.apiKey = this.config.getOrThrow('PAYMOB_API_KEY');
  }

  async charge(params: ChargeParams): Promise<PaymentResult> {
    try {
      const authResponse = await fetch(`${this.baseUrl}/auth/tokens`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: this.apiKey }),
      });
      const { token: authToken } = await authResponse.json();

      const orderResponse = await fetch(`${this.baseUrl}/ecommerce/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth_token: authToken,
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
          auth_token: authToken,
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
          integration_id: parseInt(this.integrationId),
        }),
      });
      const keyData = await keyResponse.json();

      return {
        success: true,
        gatewayRef: keyData.token,
        gatewayResponse: { paymentKey: keyData.token, referenceNumber: orderData.id?.toString() },
      };
    } catch (error) {
      this.logger.error('Fawry charge failed', error);
      return { success: false, failureReason: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  async refund(_params: RefundParams): Promise<RefundResult> {
    return { success: false, failureReason: 'Fawry refunds not supported' };
  }
}
