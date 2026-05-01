import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { throttleConfig } from './throttle.config';

@Module({
  imports: [ThrottlerModule.forRoot(throttleConfig)],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppThrottleModule {}
