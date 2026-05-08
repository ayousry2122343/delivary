import { Injectable } from '@nestjs/common';
import { RealtimeGateway } from './realtime.gateway';

@Injectable()
export class RealtimeService {
  constructor(private readonly gateway: RealtimeGateway) {}

  emitOrderStatus(tenantId: string, orderId: string, data: Record<string, unknown>) {
    this.gateway.server.to(`order:${orderId}`).emit('order:status', data);
    this.gateway.server.to(`tenant:${tenantId}`).emit('order:status', data);
  }

  emitDispatchOffer(tenantId: string, driverId: string, data: Record<string, unknown>) {
    this.gateway.server.to(`driver:${driverId}`).emit('dispatch:offer', data);
    this.gateway.server.to(`tenant:${tenantId}`).emit('dispatch:offer', data);
  }

  emitDispatchUpdate(tenantId: string, orderId: string, data: Record<string, unknown>) {
    this.gateway.server.to(`order:${orderId}`).emit('dispatch:update', data);
    this.gateway.server.to(`tenant:${tenantId}`).emit('dispatch:update', data);
  }

  emitDriverLocation(tenantId: string, driverId: string, data: Record<string, unknown>) {
    this.gateway.server.to(`driver:${driverId}`).emit('driver:location', data);
    this.gateway.server.to(`tenant:${tenantId}`).emit('driver:location', data);
  }

  emitToUser(userId: string, event: string, data: Record<string, unknown>) {
    this.gateway.server.to(`user:${userId}`).emit(event, data);
  }

  emitToVendor(vendorId: string, event: string, data: Record<string, unknown>) {
    this.gateway.server.to(`vendor:${vendorId}`).emit(event, data);
  }
}
