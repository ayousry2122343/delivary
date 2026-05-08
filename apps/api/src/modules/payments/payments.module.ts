import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { MockGatewayAdapter } from './gateways/mock-gateway.adapter';
import { CodGatewayAdapter } from './gateways/cod-gateway.adapter';
import { PAYMENT_GATEWAYS } from './gateways/payment-gateway.interface';
import type { PaymentGatewayAdapter } from './gateways/payment-gateway.interface';

@Module({
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    MockGatewayAdapter,
    CodGatewayAdapter,
    {
      provide: PAYMENT_GATEWAYS,
      useFactory: (
        mock: MockGatewayAdapter,
        cod: CodGatewayAdapter,
      ): Map<string, PaymentGatewayAdapter> => {
        const map = new Map<string, PaymentGatewayAdapter>();
        map.set('MOCK', mock);
        map.set('COD', cod);
        return map;
      },
      inject: [MockGatewayAdapter, CodGatewayAdapter],
    },
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
