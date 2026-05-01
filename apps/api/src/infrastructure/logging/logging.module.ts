import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
        transport:
          process.env.NODE_ENV !== 'production'
            ? { target: 'pino-pretty', options: { singleLine: false, colorize: true } }
            : undefined,
        autoLogging: true,
        redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.passwordHash'],
        customProps: (req) => ({
          tenantId: (req as any).tenantId,
          userId: (req as any).user?.id,
        }),
      },
    }),
  ],
  exports: [LoggerModule],
})
export class LoggingModule {}
