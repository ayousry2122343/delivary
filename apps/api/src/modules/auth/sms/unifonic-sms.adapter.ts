import { Injectable, Logger } from '@nestjs/common';
import { SmsAdapter, SmsMessage } from './sms-adapter.interface';

@Injectable()
export class UnifonicSmsAdapter implements SmsAdapter {
  readonly name = 'unifonic';
  // Logger reserved for future implementation when the real Unifonic client is wired.
  private readonly logger = new Logger(UnifonicSmsAdapter.name);

  async send(_message: SmsMessage): Promise<{ providerId: string; status: 'sent' | 'queued' }> {
    // TODO: implement real Unifonic API call (Phase 2). For now, throw to make accidental
    // production usage obvious.
    this.logger.error('UnifonicSmsAdapter is a stub — refusing to send');
    throw new Error(
      'UnifonicSmsAdapter is a stub — wire real API client before production use',
    );
  }
}
