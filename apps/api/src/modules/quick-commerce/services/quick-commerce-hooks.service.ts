import { Injectable } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { BatchDispatchService } from './batch-dispatch.service';
import { ExpressSlaService } from './express-sla.service';

@Injectable()
export class QuickCommerceHooksService {
  constructor(
    private readonly inventory: InventoryService,
    private readonly batchDispatch: BatchDispatchService,
    private readonly expressSla: ExpressSlaService,
  ) {}

  async onExpressOrderCreated(
    orderId: string,
    branchId: string,
    items: { productId: string; qty: number }[],
    zoneId: string,
    tenantId: string,
  ): Promise<void> {
    await this.inventory.reserveStock(branchId, items, orderId);
    await this.batchDispatch.findOrCreateBatch(orderId, zoneId, tenantId);
  }

  async onOrderCancelled(
    orderId: string,
    branchId: string,
    items: { productId: string; qty: number }[],
  ): Promise<void> {
    await this.inventory.releaseStock(branchId, items, orderId);
  }

  async onOrderAccepted(orderId: string): Promise<void> {
    await this.expressSla.setDeadline(orderId);
  }

  async onOrderDelivered(orderId: string): Promise<void> {
    await this.expressSla.checkSla(orderId);
  }
}
