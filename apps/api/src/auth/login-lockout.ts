import { createHash } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '@leadpilot/shared';
import { DomainError } from '../common/errors/domain-error';
import type { Env } from '../config/env.schema';
import type { WindowStore } from '../ingest/rate-limiter';
import { WINDOW_STORE } from '../redis/redis.tokens';

const WINDOW_MS = 15 * 60 * 1000;

/**
 * Locks one account's sign-in after too many wrong passwords, whatever address they come from.
 * The per-address limit stops one machine; this stops a botnet guessing one person's password
 * from thousands of addresses.
 *
 * - Counted per email (hashed: the address itself is never a Redis key), for known and unknown
 *   emails alike, so the lock says nothing about whether an account exists.
 * - Only failures count. A locked account answers 429 RATE_LIMITED with Retry-After for the rest
 *   of the 15 minutes; "Forgot password" still works.
 * - The shared public demo account is never locked: its password is public anyway, and locking
 *   it would let anyone close the demo for everyone.
 * - If Redis cannot answer, sign-in still works (the per-address limit and argon2 remain).
 */
@Injectable()
export class LoginLockout {
  private readonly logger = new Logger(LoginLockout.name);
  private readonly limit: number;
  private readonly demoEmail: string | undefined;

  constructor(
    @Inject(WINDOW_STORE) private readonly store: WindowStore,
    config: ConfigService<Env, true>,
  ) {
    this.limit = config.get('LOGIN_FAILURES_PER_ACCOUNT', { infer: true });
    this.demoEmail = config.get('DEMO_ACCOUNT_EMAIL', { infer: true })?.toLowerCase();
  }

  /** Throws 429 when this email is locked. */
  async check(email: string): Promise<void> {
    const key = this.key(email);
    if (!key) return;
    try {
      const { count, resetInMs } = await this.store.peek(key);
      if (count >= this.limit) {
        const error = new DomainError(
          ErrorCode.RATE_LIMITED,
          'Too many sign-in attempts',
          HttpStatus.TOO_MANY_REQUESTS,
        );
        throw Object.assign(error, { retryAfter: Math.max(1, Math.ceil(resetInMs / 1000)) });
      }
    } catch (error) {
      if (error instanceof DomainError) throw error;
      this.logger.warn('login lockout store unavailable, sign-in allowed');
    }
  }

  /** Counts one wrong password for this email. */
  async failed(email: string): Promise<void> {
    const key = this.key(email);
    if (!key) return;
    await this.store.hit(key, WINDOW_MS).catch(() => undefined);
  }

  private key(email: string): string | null {
    const normalized = email.trim().toLowerCase();
    if (this.limit === 0 || normalized === this.demoEmail) return null;
    return `login:fail:${createHash('sha256').update(normalized).digest('hex').slice(0, 32)}`;
  }
}
