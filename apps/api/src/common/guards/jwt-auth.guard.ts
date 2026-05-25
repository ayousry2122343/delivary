import { ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const result = await (super.canActivate(context) as Promise<boolean>);
    if (!result) return false;

    const req = context.switchToHttp().getRequest<{
      user?: { tenantId: string | null; role: string };
      tenantId?: string;
    }>();

    if (
      req.user?.tenantId &&
      req.tenantId &&
      req.user.tenantId !== req.tenantId &&
      req.user.role !== 'PLATFORM_SUPER_ADMIN'
    ) {
      throw new ForbiddenException('TENANT_MISMATCH');
    }

    return true;
  }
}
