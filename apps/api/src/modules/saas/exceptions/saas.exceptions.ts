import { HttpException, HttpStatus } from '@nestjs/common';

export class SlugTakenException extends HttpException {
  constructor() {
    super(
      { errorCode: 'SLUG_TAKEN', message: 'This slug is already taken' },
      HttpStatus.CONFLICT,
    );
  }
}

export class ReservedSlugException extends HttpException {
  constructor(slug: string) {
    super(
      { errorCode: 'SLUG_RESERVED', message: `Slug "${slug}" is reserved` },
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class WeakPasswordException extends HttpException {
  constructor(reason: string) {
    super(
      { errorCode: 'WEAK_PASSWORD', message: reason },
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class PlanNotConfiguredException extends HttpException {
  constructor(tier: string) {
    super(
      { errorCode: 'PLAN_NOT_FOUND', message: `Plan ${tier} not configured` },
      HttpStatus.BAD_REQUEST,
    );
  }
}
