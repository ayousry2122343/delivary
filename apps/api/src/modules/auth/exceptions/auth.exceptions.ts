import { HttpException, HttpStatus } from '@nestjs/common';

/** Thrown on email+password mismatch or unknown email — generic to avoid user enumeration. */
export class InvalidCredentialsException extends HttpException {
  constructor() {
    super(
      { errorCode: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
      HttpStatus.UNAUTHORIZED,
    );
  }
}

/** Thrown when registering with an email that already exists for the tenant. */
export class EmailAlreadyExistsException extends HttpException {
  constructor() {
    super(
      { errorCode: 'EMAIL_ALREADY_EXISTS', message: 'A user with this email already exists' },
      HttpStatus.CONFLICT,
    );
  }
}

/** Thrown when a non-ACTIVE user attempts to log in (suspended/inactive). */
export class UserSuspendedException extends HttpException {
  constructor() {
    super(
      { errorCode: 'USER_SUSPENDED', message: 'User account is suspended or inactive' },
      HttpStatus.FORBIDDEN,
    );
  }
}

/** Thrown when an OAuth/social login provider has not been configured yet (Phase 2). */
export class OAuthNotConfiguredException extends HttpException {
  constructor(provider: string) {
    super(
      {
        errorCode: 'OAUTH_NOT_CONFIGURED',
        message: `OAuth provider '${provider}' is not configured yet`,
      },
      HttpStatus.NOT_IMPLEMENTED,
    );
  }
}
