import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextFunction, Request, Response } from 'express';

export const PROXY_HEADER = 'x-leadpilot-proxy';
export const CLIENT_IP_HEADER = 'x-leadpilot-client-ip';

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * With PROXY_SECRET set, the API answers only requests forwarded by the web app's proxy (which
 * adds the secret), so the API host cannot be called directly to skip the edge in front of the
 * web app. Health checks stay open: the host's load balancer calls them itself.
 *
 * A request with the right secret also carries the visitor's address as the edge saw it; that
 * becomes `req.ip`, so per-address limits count each visitor, not the proxy. Without the secret
 * the header is ignored (anyone could write it).
 */
export function proxyGate(secret: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.path.startsWith('/health')) return next();
    const given = req.headers[PROXY_HEADER];
    if (typeof given !== 'string' || !same(given, secret)) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Use the web app address' } });
      return;
    }
    const ip = req.headers[CLIENT_IP_HEADER];
    if (typeof ip === 'string' && isIP(ip)) {
      Object.defineProperty(req, 'ip', { value: ip, configurable: true });
    }
    // Never handed further (logs, webhooks): it is a credential.
    delete req.headers[PROXY_HEADER];
    next();
  };
}
