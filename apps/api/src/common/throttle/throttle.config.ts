import { ThrottlerOptions } from '@nestjs/throttler';

export interface AppThrottlerConfig {
  throttlers: ThrottlerOptions[];
  errorMessage: string;
}

export const throttleConfig: AppThrottlerConfig = {
  throttlers: [
    { name: 'auth', ttl: 60_000, limit: 5 }, // 5 req / 60s for auth endpoints
    { name: 'mutation', ttl: 60_000, limit: 60 }, // 60 req / 60s for mutations
    { name: 'read', ttl: 60_000, limit: 300 }, // 300 req / 60s for reads (DEFAULT)
  ],
  errorMessage: 'Too many requests',
};
