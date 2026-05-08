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
export class CodGatewayAdapter implements PaymentGatewayAdapter {
  readonly name = 'COD';
  private readonly logger = new Logger(CodGatewayAdapter.name);

  async charge(params: ChargeParams): Promise<PaymentResult> {
    this.logger.log(
      `[COD] order=${params.orderId} amount=${params.amount} ${params.currency} — collect on delivery`,
    );
    return {
      success: true,
      gatewayRef: `cod_${createId()}`,
      gatewayResponse: {
        provider: 'cod',
        note: 'Cash on delivery — no charge processed',
      },
    };
  }

  async refund(params: RefundParams): Promise<RefundResult> {
    this.logger.log(
      `[COD REFUND] ref=${params.gatewayRef} amount=${params.amount} — manual refund`,
    );
    return {
      success: true,
      gatewayRef: `cod_refund_${createId()}`,
    };
  }
}
