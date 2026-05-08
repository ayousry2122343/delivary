import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Server, Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { RedisService } from '../../infrastructure/redis/redis.service';

interface ClientMeta {
  userId: string;
  tenantId: string | null;
  role: string;
}

@WebSocketGateway({
  namespace: '/ws',
  cors: { origin: '*' },
})
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly clients = new Map<string, ClientMeta>();

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly redis: RedisService,
  ) {}

  afterInit(server: Server) {
    try {
      const pubClient = this.redis.client.duplicate();
      const subClient = this.redis.client.duplicate();
      server.adapter(createAdapter(pubClient, subClient));
      this.logger.log('Socket.IO Redis adapter attached');
    } catch (err) {
      this.logger.warn('Redis adapter setup failed — running without clustering', err);
    }
  }

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth as { token?: string }).token ??
        client.handshake.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        client.disconnect(true);
        return;
      }

      const secret = this.config.get<string>('JWT_ACCESS_SECRET');
      const payload = await this.jwt.verifyAsync<{
        sub: string;
        tenantId: string | null;
        role: string;
      }>(token, { secret });

      const meta: ClientMeta = {
        userId: payload.sub,
        tenantId: payload.tenantId,
        role: payload.role,
      };
      this.clients.set(client.id, meta);

      if (meta.tenantId) {
        await client.join(`tenant:${meta.tenantId}`);
      }
      await client.join(`user:${meta.userId}`);

      if (meta.role === 'DRIVER') {
        await client.join(`driver:${meta.userId}`);
      }

      this.logger.debug(`Client ${client.id} connected — user=${meta.userId} role=${meta.role}`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.clients.delete(client.id);
    this.logger.debug(`Client ${client.id} disconnected`);
  }

  @SubscribeMessage('join:order')
  async handleJoinOrder(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { orderId: string },
  ) {
    if (!data?.orderId) return;
    await client.join(`order:${data.orderId}`);
    return { event: 'joined', data: { room: `order:${data.orderId}` } };
  }

  @SubscribeMessage('join:vendor')
  async handleJoinVendor(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { vendorId: string },
  ) {
    const meta = this.clients.get(client.id);
    if (!meta || !data?.vendorId) return;
    if (!['VENDOR_OWNER', 'VENDOR_STAFF', 'TENANT_ADMIN', 'PLATFORM_SUPER_ADMIN'].includes(meta.role)) {
      return;
    }
    await client.join(`vendor:${data.vendorId}`);
    return { event: 'joined', data: { room: `vendor:${data.vendorId}` } };
  }

  @SubscribeMessage('driver:location')
  handleDriverLocation(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { lat: number; lng: number; orderId?: string },
  ) {
    const meta = this.clients.get(client.id);
    if (!meta || meta.role !== 'DRIVER') return;

    const payload = {
      driverId: meta.userId,
      lat: data.lat,
      lng: data.lng,
      timestamp: new Date().toISOString(),
    };

    if (meta.tenantId) {
      this.server.to(`tenant:${meta.tenantId}`).emit('driver:location', payload);
    }
    if (data.orderId) {
      this.server.to(`order:${data.orderId}`).emit('driver:location', payload);
    }
  }
}
