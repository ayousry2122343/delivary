import { describe, it, expect, beforeEach } from 'vitest';
import { MockSmsAdapter } from './mock-sms.adapter';

describe('MockSmsAdapter', () => {
  let adapter: MockSmsAdapter;

  beforeEach(() => {
    adapter = new MockSmsAdapter();
  });

  it('stores sent messages in sentMessages and exposes "mock" name', async () => {
    expect(adapter.name).toBe('mock');
    await adapter.send({ to: '+201234567890', body: 'hello world' });
    expect(adapter.sentMessages).toHaveLength(1);
    expect(adapter.sentMessages[0]).toMatchObject({
      to: '+201234567890',
      body: 'hello world',
    });
  });

  it('returns a providerId prefixed with "mock_" and status "sent"', async () => {
    const result = await adapter.send({ to: '+201234567890', body: 'hi' });
    expect(result.providerId).toMatch(/^mock_/);
    expect(result.status).toBe('sent');
  });
});
