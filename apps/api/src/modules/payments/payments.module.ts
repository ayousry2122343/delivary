import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaymobWebhookController } from './paymob-webhook.controller';
import { MockGatewayAdapter } from './gateways/mock-gateway.adapter';
import { CodGatewayAdapter } from './gateways/cod-gateway.adapter';
import { PaymobGatewayAdapter } from './gateways/paymob-gateway.adapter';
import { FawryGatewayAdapter } from './gateways/fawry-gateway.adapter';
import { PAYMENT_GATEWAYS } from './gateways/payment-gateway.interface';
import type { PaymentGatewayAdapter } from './gateways/payment-gateway.interface';

@Module({
  imports: [ConfigModule],
  controllers: [PaymentsController, PaymobWebhookController],
  providers: [
    PaymentsService,
    MockGatewayAdapter,
    CodGatewayAdapter,
    PaymobGatewayAdapter,
    FawryGatewayAdapter,
    {
      provide: PAYMENT_GATEWAYS,
      useFactory: (
        mock: MockGatewayAdapter,
        cod: CodGatewayAdapter,
        paymob: PaymobGatewayAdapter,
        fawry: FawryGatewayAdapter,
      ): Map<string, PaymentGatewayAdapter> => {
        const map = new Map<string, PaymentGatewayAdapter>();
        map.set('MOCK', mock);
        map.set('COD', cod);
        map.set('PAYMOB', paymob);
        map.set('FAWRY', fawry);
        return map;
      },
      inject: [MockGatewayAdapter, CodGatewayAdapter, PaymobGatewayAdapter, FawryGatewayAdapter],
    },
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
