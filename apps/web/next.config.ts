import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// Next.js only reads .env files from apps/web; the repo keeps a single .env at
// the root. Load it here (never overrides variables already set, e.g. in CI).
const rootEnv = resolve(__dirname, '../../.env');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

const nextConfig: NextConfig = {
  // The render checks (`pnpm test:render`) build into their own folder, so they
  // never touch the `.next` that a running `pnpm dev` uses.
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  // The free demo deploy (docs/deploy-free.md): the API lives on another domain, so the web app
  // forwards /api/* to it. Browser, web and API then share one site and the sign-in cookie works.
  async rewrites() {
    const target = process.env.API_PROXY_TARGET?.replace(/\/$/, '');
    return target ? [{ source: '/api/:path*', destination: `${target}/:path*` }] : [];
  },
  async headers() {
    return [
      {
        // Every page: no MIME sniffing, a short Referer, no camera/mic/location, HTTPS only.
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        ],
      },
      {
        // No other site may show the app in a frame (clickjacking: a hidden "Delete" under a
        // fake button). The public contact form (/f/...) stays embeddable on customers' sites.
        source: '/((?!f/).*)',
        // (The full Content Security Policy, frame-ancestors included, is set per request in proxy.ts.)
        headers: [{ key: 'X-Frame-Options', value: 'DENY' }],
      },
      {
        // The invite page is private: a browser never puts a fragment in a Referer, but
        // belt and braces, send none, and keep the page out of caches.
        source: '/invite',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
