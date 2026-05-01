import { Injectable, Logger } from '@nestjs/common';
import { createId } from '@paralleldrive/cuid2';
import { SmsAdapter, SmsMessage } from './sms-adapter.interface';

@Injectable()
export class MockSmsAdapter implements SmsAdapter {
  readonly name = 'mock';
  private readonly logger = new Logger(MockSmsAdapter.name);
  public sentMessages: SmsMessage[] = [];

  async send(message: SmsMessage): Promise<{ providerId: string; status: 'sent' }> {
    this.sentMessages.push(message);
    this.logger.log(`[MOCK SMS] to=${message.to} body=${message.body}`);
    return { providerId: `mock_${createId()}`, status: 'sent' };
  }
}
