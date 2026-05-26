import { Controller, Post, Body, Query, Logger, BadRequestException } from '@nestjs/common';
import { PaymobGatewayAdapter } from './gateways/paymob-gateway.adapter';
import { PaymentsService } from './payments.service';

@Controller('payments/webhooks')
export class PaymobWebhookController {
  private readonly logger = new Logger(PaymobWebhookController.name);

  constructor(
    private readonly paymobGateway: PaymobGatewayAdapter,
    private readonly paymentsService: PaymentsService,
  ) {}

  @Post('paymob')
  async handlePaymobCallback(
    @Body() body: Record<string, unknown>,
    @Query('hmac') hmac: string,
  ) {
    const obj = body['obj'] as Record<string, unknown> | undefined;
    if (!obj) throw new BadRequestException('Invalid callback payload');

    const isValid = this.paymobGateway.verifyHmac(obj, hmac);
    if (!isValid) {
      this.logger.warn('Invalid HMAC received on Paymob webhook');
      throw new BadRequestException('Invalid HMAC signature');
    }

    const success = obj['success'] === true;
    const transactionId = obj['order']?.toString();

    if (!transactionId) {
      this.logger.warn('No transaction ID in Paymob callback');
      return { received: true };
    }

    if (success) {
      await this.paymentsService.confirmPayment(transactionId, obj);
      this.logger.log(`Payment confirmed: ${transactionId}`);
    } else {
      this.logger.warn(`Payment failed: ${transactionId}`);
    }

    return { received: true };
  }
}
