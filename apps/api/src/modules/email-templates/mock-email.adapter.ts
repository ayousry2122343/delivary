import { Injectable, Logger } from '@nestjs/common';
import { EmailAdapter } from './email.adapter';

@Injectable()
export class MockEmailAdapter implements EmailAdapter {
  private readonly logger = new Logger(MockEmailAdapter.name);
  public readonly sentEmails: { to: string; subject: string; htmlBody: string }[] = [];

  async sendEmail(to: string, subject: string, htmlBody: string): Promise<void> {
    this.sentEmails.push({ to, subject, htmlBody });
    this.logger.log(`[MOCK EMAIL] to=${to} subject=${subject}`);
  }
}
