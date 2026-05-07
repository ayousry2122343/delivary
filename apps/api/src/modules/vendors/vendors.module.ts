import { Module } from '@nestjs/common';
import { VendorsController } from './vendors.controller';
import { VendorsService } from './services/vendors.service';
import { BranchesService } from './services/branches.service';

@Module({
  controllers: [VendorsController],
  providers: [VendorsService, BranchesService],
  exports: [VendorsService, BranchesService],
})
export class VendorsModule {}
