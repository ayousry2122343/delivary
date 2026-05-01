import { HttpException, HttpStatus } from '@nestjs/common';

export class TenantNotFoundException extends HttpException {
  constructor() {
    super(
      { errorCode: 'TENANT_NOT_FOUND', message: 'Tenant context required' },
      HttpStatus.NOT_FOUND,
    );
  }
}

export class TenantInactiveException extends HttpException {
  constructor(reason: string) {
    super(
      { errorCode: 'TENANT_INACTIVE', message: reason },
      HttpStatus.FORBIDDEN,
    );
  }
}
