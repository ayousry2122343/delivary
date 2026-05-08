import { Module } from '@nestjs/common';
import { EmailTemplatesController } from './email-templates.controller';
import { EmailTemplatesService } from './email-templates.service';
import { MockEmailAdapter } from './mock-email.adapter';
import { EMAIL_ADAPTER } from './email.token';

@Module({
  controllers: [EmailTemplatesController],
  providers: [
    EmailTemplatesService,
    { provide: EMAIL_ADAPTER, useClass: MockEmailAdapter },
  ],
  exports: [EmailTemplatesService],
})
export class EmailTemplatesModule {}
