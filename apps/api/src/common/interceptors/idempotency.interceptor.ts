import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable, of, tap } from 'rxjs';
import { RedisService } from '../../infrastructure/redis/redis.service';

const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);

  constructor(private readonly redis: RedisService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest();
    const method = request.method as string;
    if (!['POST', 'PUT', 'PATCH'].includes(method)) {
      return next.handle();
    }
    const key = request.headers['x-idempotency-key'] as string | undefined;
    if (!key) return next.handle();

    const tenantId = request.tenantId ?? 'no-tenant';
    const userId = request.user?.id ?? 'anon';
    const cacheKey = `idempotency:${tenantId}:${userId}:${key}`;

    const cached = await this.redis.client.get(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as { status: number; body: unknown };
      const response = context.switchToHttp().getResponse();
      response.status(parsed.status);
      this.logger.debug(`Idempotency cache hit: ${cacheKey}`);
      return of(parsed.body);
    }

    return next.handle().pipe(
      tap(async (body) => {
        const response = context.switchToHttp().getResponse();
        const status = response.statusCode ?? 200;
        if (status >= 200 && status < 300) {
          await this.redis.client.set(
            cacheKey,
            JSON.stringify({ status, body }),
            'EX',
            IDEMPOTENCY_TTL_SECONDS,
          );
        }
      }),
    );
  }
}
