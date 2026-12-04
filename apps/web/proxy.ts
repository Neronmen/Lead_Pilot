import { NextResponse, type NextRequest } from 'next/server';

/**
 * Runs before every page and every /api call.
 *
 * 1. Content Security Policy with a fresh nonce per request: only scripts the app itself put on
 *    the page can run, so an injected <script> (XSS) is refused by the browser. Next.js adds the
 *    nonce to its own scripts; the root layout adds it to the theme script.
 * 2. The free demo deploy forwards /api/* to the API host. When PROXY_SECRET is set, it sends the
 *    secret and the visitor's address along: the API then refuses anyone who calls its host
 *    directly (skipping this edge), and rate limits each real visitor, not the proxy.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/api/')) return forwardToApi(request);
  return withCsp(request);
}

const PROXY_HEADER = 'x-leadpilot-proxy';
const CLIENT_IP_HEADER = 'x-leadpilot-client-ip';

function forwardToApi(request: NextRequest) {
  const target = process.env.API_PROXY_TARGET?.replace(/\/$/, '');
  const secret = process.env.PROXY_SECRET;
  // Without both, next.config's plain rewrite (or a direct API URL) handles /api.
  if (!target || !secret) return NextResponse.next();

  const headers = new Headers(request.headers);
  headers.set(PROXY_HEADER, secret);
  // Set by Vercel from the connection itself, so a visitor cannot choose it.
  const ip =
    request.headers.get('x-real-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (ip) headers.set(CLIENT_IP_HEADER, ip);
  else headers.delete(CLIENT_IP_HEADER);

  const url = new URL(`${target}${request.nextUrl.pathname.slice('/api'.length)}`);
  url.search = request.nextUrl.search;
  return NextResponse.rewrite(url, { request: { headers } });
}

function withCsp(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === 'development';
  const api = apiOrigin();
  // The public contact form (/f/...) may be embedded on a customer's own site.
  const embeddable = request.nextUrl.pathname.startsWith('/f/');
  const policy = [
    "default-src 'self'",
    // 'strict-dynamic': scripts loaded by a trusted (nonced) script are trusted too.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // Inline style attributes (Radix positioning, chart bars) need 'unsafe-inline'; styles
    // cannot run code.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${api ? ` ${api}` : ''}${dev ? ' ws:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    embeddable ? '' : "frame-ancestors 'none'",
    dev ? '' : 'upgrade-insecure-requests',
  ]
    .filter(Boolean)
    .join('; ');

  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

/** The API's origin when the browser calls it directly (not through /api on this site). */
function apiOrigin(): string | null {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL ?? '').origin;
  } catch {
    return null;
  }
}

export const config = {
  // Not static files: they carry no script and need no nonce.
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png).*)',
      missing: [{ type: 'header', key: 'next-router-prefetch' }],
    },
  ],
};
