import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Thrown when a caller requests a new OTP challenge while an active (non-expired,
 * non-consumed) challenge already exists for the same (tenant, identifier, purpose)
 * within the rate-limit window.
 */
export class TooManyOtpRequestsException extends HttpException {
  constructor(message = 'Too many OTP requests. Please wait before requesting another code.') {
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        errorCode: 'OTP_TOO_MANY_REQUESTS',
        message,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

/** Thrown when the OTP challenge has expired. */
export class OtpExpiredException extends HttpException {
  constructor(message = 'OTP challenge has expired.') {
    super(
      {
        statusCode: HttpStatus.GONE,
        errorCode: 'OTP_EXPIRED',
        message,
      },
      HttpStatus.GONE,
    );
  }
}

/** Thrown when an attempt is made to verify an already-consumed OTP challenge. */
export class OtpAlreadyConsumedException extends HttpException {
  constructor(message = 'OTP challenge has already been used.') {
    super(
      {
        statusCode: HttpStatus.GONE,
        errorCode: 'OTP_ALREADY_CONSUMED',
        message,
      },
      HttpStatus.GONE,
    );
  }
}

/** Thrown when the OTP code does not match the stored hash. */
export class OtpInvalidCodeException extends HttpException {
  constructor(message = 'Invalid OTP code.') {
    super(
      {
        statusCode: HttpStatus.BAD_REQUEST,
        errorCode: 'OTP_INVALID',
        message,
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

/** Thrown when an OTP challenge has been verified too many times. */
export class OtpMaxAttemptsExceededException extends HttpException {
  constructor(message = 'Maximum OTP verification attempts exceeded.') {
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        errorCode: 'OTP_MAX_ATTEMPTS',
        message,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
