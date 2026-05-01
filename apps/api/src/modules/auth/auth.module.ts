import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { OtpService } from './services/otp.service';
import { JwtTokenService } from './services/jwt-token.service';
import { PasswordService } from './services/password.service';
import { RefreshTokenRepository } from './repositories/refresh-token.repository';
import { JwtStrategy } from './strategies/jwt.strategy';
import { GoogleStrategy } from './strategies/google.strategy';
import { AppleStrategy } from './strategies/apple.strategy';
import { FacebookStrategy } from './strategies/facebook.strategy';
import { SMS_ADAPTER } from './sms/sms.token';
import { MockSmsAdapter } from './sms/mock-sms.adapter';
import { UnifonicSmsAdapter } from './sms/unifonic-sms.adapter';
import { AuthController } from './auth.controller';
import { TokenController } from './token.controller';
import { MeController } from './me.controller';
import { DevicesController } from './devices.controller';
import { EmailAuthController } from './email-auth.controller';
import { SocialAuthController } from './social-auth.controller';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      useFactory: () => ({
        // Per-call secrets are passed through JwtTokenService; this default keeps
        // JwtService happy when nothing is provided.
        secret:
          process.env.JWT_ACCESS_SECRET ?? 'fallback_dev_only_change_me_change_me_change_me',
      }),
    }),
  ],
  controllers: [
    AuthController,
    TokenController,
    MeController,
    DevicesController,
    EmailAuthController,
    SocialAuthController,
  ],
  providers: [
    OtpService,
    JwtTokenService,
    PasswordService,
    RefreshTokenRepository,
    JwtStrategy,
    GoogleStrategy,
    AppleStrategy,
    FacebookStrategy,
    {
      provide: SMS_ADAPTER,
      useFactory: () => {
        const provider = process.env.SMS_PROVIDER ?? 'mock';
        return provider === 'unifonic' ? new UnifonicSmsAdapter() : new MockSmsAdapter();
      },
    },
  ],
  exports: [
    OtpService,
    JwtTokenService,
    PasswordService,
    RefreshTokenRepository,
    JwtStrategy,
    PassportModule,
    SMS_ADAPTER,
  ],
})
export class AuthModule {}
