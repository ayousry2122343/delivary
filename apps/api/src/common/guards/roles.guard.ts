import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: { role?: UserRole } }>();
    const user = request.user;

    if (!user || !user.role) {
      throw new ForbiddenException('Insufficient role');
    }

    // PLATFORM_SUPER_ADMIN is the platform-wide god role: it supersedes every
    // per-endpoint @Roles list. A super-admin can do anything a tenant-scoped
    // role can, so it must never be 403'd for being omitted from a handler's
    // @Roles (e.g. corporate, support/escalate, pharmacy detail). Without this
    // bypass the admin-web console (which authenticates as PLATFORM_SUPER_ADMIN)
    // is locked out of every endpoint that forgot to list the super-admin role.
    if (user.role === UserRole.PLATFORM_SUPER_ADMIN) {
      return true;
    }

    if (!requiredRoles.includes(user.role)) {
      throw new ForbiddenException('Insufficient role');
    }

    return true;
  }
}
