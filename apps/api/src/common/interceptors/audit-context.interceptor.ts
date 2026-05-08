import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';

@Injectable()
export class AuditContextInterceptor implements NestInterceptor {
  constructor(private readonly tenantCtx: TenantContextService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();

    const user = request.user as { id?: string } | undefined;
    if (user?.id) {
      this.tenantCtx.setUserId(user.id);
    }

    const ip = request.ip ?? request.socket?.remoteAddress ?? null;
    if (ip) {
      this.tenantCtx.setIpAddress(ip);
    }

    const userAgent = request.headers?.['user-agent'] ?? null;
    if (userAgent) {
      this.tenantCtx.setUserAgent(userAgent);
    }

    return next.handle();
  }
}
