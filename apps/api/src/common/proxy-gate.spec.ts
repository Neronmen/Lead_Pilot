import type { NextFunction, Request, Response } from 'express';
import { proxyGate } from './proxy-gate';

const SECRET = 's'.repeat(40);

function run(path: string, headers: Record<string, string>) {
  const req = { path, headers: { ...headers }, ip: '10.0.0.1' } as unknown as Request;
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  const next = jest.fn() as unknown as NextFunction;
  proxyGate(SECRET)(req, res as unknown as Response, next);
  return { req, res, next: next as unknown as jest.Mock };
}

describe('proxyGate', () => {
  it('refuses a direct call without the secret, or with a wrong one', () => {
    const cases: Record<string, string>[] = [
      {},
      { 'x-leadpilot-proxy': 'wrong' },
      { 'x-leadpilot-proxy': `${SECRET}x` },
    ];
    for (const headers of cases) {
      const { res, next } = run('/leads', headers);
      expect(res.statusCode).toBe(403);
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('lets the proxy in, takes the visitor address it reports, and drops the secret', () => {
    const { req, next } = run('/leads', {
      'x-leadpilot-proxy': SECRET,
      'x-leadpilot-client-ip': '203.0.113.9',
    });
    expect(next).toHaveBeenCalled();
    expect(req.ip).toBe('203.0.113.9');
    expect(req.headers['x-leadpilot-proxy']).toBeUndefined();
  });

  it('ignores a visitor address that is not an IP', () => {
    const { req } = run('/leads', {
      'x-leadpilot-proxy': SECRET,
      'x-leadpilot-client-ip': 'evil, 1.2.3.4',
    });
    expect(req.ip).toBe('10.0.0.1');
  });

  it('keeps health checks open for the host', () => {
    expect(run('/health/live', {}).next).toHaveBeenCalled();
  });
});
