import { Module } from '@nestjs/common';
import { DriversController } from './drivers.controller';
import { DriversService } from './services/drivers.service';
import { VehiclesService } from './services/vehicles.service';
import { DocumentsService } from './services/documents.service';
import { ShiftsService } from './services/shifts.service';

@Module({
  controllers: [DriversController],
  providers: [DriversService, VehiclesService, DocumentsService, ShiftsService],
  exports: [DriversService],
})
export class DriversModule {}
