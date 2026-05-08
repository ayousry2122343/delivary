import { Injectable, Logger } from '@nestjs/common';
import { createId } from '@paralleldrive/cuid2';
import type {
  PaymentGatewayAdapter,
  ChargeParams,
  PaymentResult,
  RefundParams,
  RefundResult,
} from './payment-gateway.interface';

@Injectable()
export class MockGatewayAdapter implements PaymentGatewayAdapter {
  readonly name = 'MOCK';
  private readonly logger = new Logger(MockGatewayAdapter.name);

  async charge(params: ChargeParams): Promise<PaymentResult> {
    this.logger.log(
      `[MOCK CHARGE] order=${params.orderId} amount=${params.amount} ${params.currency}`,
    );
    return {
      success: true,
      gatewayRef: `mock_pay_${createId()}`,
      gatewayResponse: {
        provider: 'mock',
        orderId: params.orderId,
        amount: params.amount,
        currency: params.currency,
        timestamp: new Date().toISOString(),
      },
    };
  }

  async refund(params: RefundParams): Promise<RefundResult> {
    this.logger.log(
      `[MOCK REFUND] ref=${params.gatewayRef} amount=${params.amount} ${params.currency}`,
    );
    return {
      success: true,
      gatewayRef: `mock_refund_${createId()}`,
    };
  }
}
