import { Module } from '@nestjs/common';
import { PharmacyController } from './pharmacy.controller';
import { PrescriptionsService } from './services/prescriptions.service';
import { PharmacyOrdersService } from './services/pharmacy-orders.service';
import { PharmacyAdminService } from './services/pharmacy-admin.service';

@Module({
  controllers: [PharmacyController],
  providers: [PrescriptionsService, PharmacyOrdersService, PharmacyAdminService],
  exports: [PrescriptionsService],
})
export class PharmacyModule {}
