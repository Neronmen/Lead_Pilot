import type { ConfigService } from '@nestjs/config';
import { DomainError } from '../common/errors/domain-error';
import { MemoryWindowStore } from '../ingest/rate-limiter';
import { LoginLockout } from './login-lockout';

const config = (values: Record<string, unknown>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService<never, true>;

describe('LoginLockout', () => {
  const make = (now = { t: 0 }) =>
    new LoginLockout(
      new MemoryWindowStore(() => now.t),
      config({ LOGIN_FAILURES_PER_ACCOUNT: 3, DEMO_ACCOUNT_EMAIL: 'demo@leadpilot-demo.com' }),
    );

  it('locks one account after too many wrong passwords, from any address, for 15 minutes', async () => {
    const now = { t: 0 };
    const lockout = make(now);
    for (let i = 0; i < 3; i++) {
      await lockout.check('Owner@Acme.com');
      await lockout.failed('owner@acme.com ');
    }
    const error = await lockout.check('owner@acme.com').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).status).toBe(429);
    expect((error as { retryAfter: number }).retryAfter).toBeGreaterThan(800);
    // Another account is not affected.
    await expect(lockout.check('other@acme.com')).resolves.toBeUndefined();
    // After the window, sign-in is open again.
    now.t += 15 * 60 * 1000 + 1;
    await expect(lockout.check('owner@acme.com')).resolves.toBeUndefined();
  });

  it('never locks the public demo account', async () => {
    const lockout = make();
    for (let i = 0; i < 10; i++) await lockout.failed('demo@leadpilot-demo.com');
    await expect(lockout.check('DEMO@leadpilot-demo.com')).resolves.toBeUndefined();
  });

  it('lets people sign in when the counter store is down', async () => {
    const lockout = new LoginLockout(
      {
        hit: () => Promise.reject(new Error('down')),
        peek: () => Promise.reject(new Error('down')),
        clear: () => Promise.resolve(),
      },
      config({ LOGIN_FAILURES_PER_ACCOUNT: 3 }),
    );
    await lockout.failed('a@b.co');
    await expect(lockout.check('a@b.co')).resolves.toBeUndefined();
  });
});
