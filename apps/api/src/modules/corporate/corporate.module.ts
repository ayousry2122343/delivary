import { Module } from '@nestjs/common';
import { CorporateController } from './corporate.controller';
import { CorporateAccountsService } from './services/corporate-accounts.service';
import { CorporateDepartmentsService } from './services/corporate-departments.service';
import { CorporateMembersService } from './services/corporate-members.service';
import { CorporateOrdersService } from './services/corporate-orders.service';
import { CorporateInvoicesService } from './services/corporate-invoices.service';
import { CorporateReportsService } from './services/corporate-reports.service';
import { CorporateVendorRulesService } from './services/corporate-vendor-rules.service';

@Module({
  controllers: [CorporateController],
  providers: [
    CorporateAccountsService,
    CorporateDepartmentsService,
    CorporateMembersService,
    CorporateOrdersService,
    CorporateInvoicesService,
    CorporateReportsService,
    CorporateVendorRulesService,
  ],
  exports: [CorporateOrdersService],
})
export class CorporateModule {}
