import { Module } from '@nestjs/common';
import { QuickCommerceController } from './quick-commerce.controller';
import { ExpressConfigService } from './services/express-config.service';
import { InventoryService } from './services/inventory.service';
import { BatchDispatchService } from './services/batch-dispatch.service';
import { ExpressSlaService } from './services/express-sla.service';
import { QuickCommerceHooksService } from './services/quick-commerce-hooks.service';

@Module({
  controllers: [QuickCommerceController],
  providers: [
    ExpressConfigService,
    InventoryService,
    BatchDispatchService,
    ExpressSlaService,
    QuickCommerceHooksService,
  ],
  exports: [QuickCommerceHooksService, ExpressConfigService],
})
export class QuickCommerceModule {}
