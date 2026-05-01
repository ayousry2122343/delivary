import { Module } from '@nestjs/common';
import { OtpService } from './services/otp.service';
import { SMS_ADAPTER } from './sms/sms.token';
import { MockSmsAdapter } from './sms/mock-sms.adapter';
import { UnifonicSmsAdapter } from './sms/unifonic-sms.adapter';
import { AuthController } from './auth.controller';

@Module({
  controllers: [AuthController],
  providers: [
    OtpService,
    {
      provide: SMS_ADAPTER,
      useFactory: () => {
        const provider = process.env.SMS_PROVIDER ?? 'mock';
        return provider === 'unifonic' ? new UnifonicSmsAdapter() : new MockSmsAdapter();
      },
    },
  ],
  exports: [OtpService, SMS_ADAPTER],
})
export class AuthModule {}
