export interface SmsMessage {
  to: string; // E.164
  body: string;
  tenantId?: string;
}

export interface SmsAdapter {
  send(message: SmsMessage): Promise<{ providerId: string; status: 'sent' | 'queued' }>;
  name: string;
}
