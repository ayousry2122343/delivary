import { Module } from '@nestjs/common';
import { ComplianceController } from './compliance.controller';
import { AuditService } from './audit.service';
import { ConsentService } from './consent.service';
import { ComplianceService } from './compliance.service';

@Module({
  controllers: [ComplianceController],
  providers: [AuditService, ConsentService, ComplianceService],
  exports: [AuditService, ConsentService, ComplianceService],
})
export class ComplianceModule {}
