import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { throttleConfig } from './throttle.config';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      ...throttleConfig,
      // Tests can opt out by setting THROTTLER_DISABLED=1 to avoid
      // tripping the auth throttler (5/60s) across multi-step flows.
      skipIf: () => process.env.THROTTLER_DISABLED === '1',
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppThrottleModule {}
