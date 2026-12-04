import type { ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import type { PinoLogger } from 'nestjs-pino';
import { DomainError } from '../common/errors/domain-error';
import { MemoryWindowStore, type WindowStore } from '../ingest/rate-limiter';
import type { PrismaService } from '../prisma/prisma.service';
import {
  ApiRateLimitGuard,
  DemoGuard,
  NotForDemo,
  RouteLimit,
  SkipApiRateLimit,
} from './abuse-guards';
import { setAuthContext } from './auth-context';

class Routes {
  @NotForDemo()
  changePassword() {}
  @RouteLimit('export', 2)
  exportCsv() {}
  @SkipApiRateLimit()
  ingest() {}
  list() {}
}

const config = (values: Record<string, unknown>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService<never, true>;
const logger = { warn: jest.fn() } as unknown as PinoLogger;

function call(handler: keyof Routes, opts: { userId?: string; ip?: string } = {}) {
  const request = { ip: opts.ip ?? '203.0.113.7' } as Request;
  if (opts.userId)
    setAuthContext(request, {
      userId: opts.userId,
      workspaceId: 'ws-1',
      membershipId: 'm',
      role: 'OWNER',
    });
  const headers: Record<string, string> = {};
  const response = { setHeader: (k: string, v: string) => (headers[k] = v) } as unknown as Response;
  const context = {
    getHandler: () => Routes.prototype[handler],
    getClass: () => Routes,
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
  } as unknown as ExecutionContext;
  return { context, headers };
}

async function rejected(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(DomainError);
  return error as DomainError;
}

describe('ApiRateLimitGuard', () => {
  const guard = (limit: number, store: WindowStore = new MemoryWindowStore()) =>
    new ApiRateLimitGuard(
      new Reflector(),
      store,
      config({ API_RATE_LIMIT_PER_MINUTE: limit }),
      logger,
    );

  it('answers 429 with Retry-After after the limit, per person and address', async () => {
    const g = guard(3);
    for (let i = 0; i < 3; i++)
      await expect(g.canActivate(call('list', { userId: 'a' }).context)).resolves.toBe(true);
    const blocked = call('list', { userId: 'a' });
    const error = await rejected(g.canActivate(blocked.context));
    expect(error.status).toBe(429);
    expect(Number(blocked.headers['Retry-After'])).toBeGreaterThan(0);
    // The same shared (demo) account from another address, and another person, still get in.
    await expect(
      g.canActivate(call('list', { userId: 'a', ip: '198.51.100.9' }).context),
    ).resolves.toBe(true);
    await expect(g.canActivate(call('list', { userId: 'b' }).context)).resolves.toBe(true);
  });

  it('counts signed-out callers by address', async () => {
    const g = guard(1);
    await g.canActivate(call('list').context);
    await rejected(g.canActivate(call('list').context));
    await expect(g.canActivate(call('list', { ip: '198.51.100.9' }).context)).resolves.toBe(true);
  });

  it('gives a heavy route its own small allowance per workspace', async () => {
    const g = guard(100);
    await g.canActivate(call('exportCsv', { userId: 'a' }).context);
    await g.canActivate(call('exportCsv', { userId: 'b' }).context);
    const error = await rejected(
      g.canActivate(call('exportCsv', { userId: 'c', ip: '192.0.2.1' }).context),
    );
    expect(error.status).toBe(429);
  });

  it('skips routes with their own limits, and everything when the limit is 0', async () => {
    const g = guard(1);
    for (let i = 0; i < 5; i++)
      await expect(g.canActivate(call('ingest').context)).resolves.toBe(true);
    const off = guard(0);
    for (let i = 0; i < 5; i++)
      await expect(off.canActivate(call('exportCsv', { userId: 'a' }).context)).resolves.toBe(true);
  });

  it('lets requests through when the counter store is down', async () => {
    const broken: WindowStore = {
      hit: () => Promise.reject(new Error('redis down')),
      peek: () => Promise.reject(new Error('redis down')),
      clear: () => Promise.resolve(),
    };
    await expect(guard(1, broken).canActivate(call('list', { userId: 'a' }).context)).resolves.toBe(
      true,
    );
  });
});

describe('DemoGuard', () => {
  const prisma = (email: string) =>
    ({ user: { findUnique: jest.fn(async () => ({ email })) } }) as unknown as PrismaService;
  const guard = (email: string, demo?: string) =>
    new DemoGuard(new Reflector(), prisma(email), config({ DEMO_ACCOUNT_EMAIL: demo }));

  it('refuses marked routes for the demo account', async () => {
    const error = await rejected(
      guard('Demo@LeadPilot-demo.com', 'demo@leadpilot-demo.com').canActivate(
        call('changePassword', { userId: 'demo' }).context,
      ),
    );
    expect(error.status).toBe(403);
  });

  it('lets the demo account use everything else, and real people use everything', async () => {
    await expect(
      guard('demo@leadpilot-demo.com', 'demo@leadpilot-demo.com').canActivate(
        call('list', { userId: 'demo' }).context,
      ),
    ).resolves.toBe(true);
    await expect(
      guard('owner@acme.com', 'demo@leadpilot-demo.com').canActivate(
        call('changePassword', { userId: 'o' }).context,
      ),
    ).resolves.toBe(true);
    // No demo configured (a real deployment): nothing is looked up or refused.
    await expect(
      guard('demo@leadpilot-demo.com').canActivate(
        call('changePassword', { userId: 'demo' }).context,
      ),
    ).resolves.toBe(true);
  });
});
