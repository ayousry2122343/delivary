import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { PharmacyModule } from '../pharmacy/pharmacy.module';
import { QuickCommerceModule } from '../quick-commerce/quick-commerce.module';

@Module({
  imports: [PharmacyModule, QuickCommerceModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
