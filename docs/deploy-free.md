# The free public demo

The demo anyone can open from the README: made-up leads, a "Explore the demo workspace" button, no sign-ups.
It costs nothing and needs no card. For real customers, use [deploy.md](deploy.md) instead.

| Part | Where | Notes |
| --- | --- | --- |
| Web (Next.js) | Vercel, Hobby plan | Forwards `/api/*` to the API, so the browser sees one site and the sign-in cookie works |
| API + PostgreSQL + Redis | One Docker container on Render, free plan | [deploy/demo/Dockerfile](../deploy/demo/Dockerfile): the database is inside and is filled with the demo workspace on every start |

The free API sleeps after 15 minutes without visitors. The first visit after that waits about a minute while
it starts and seeds the demo. Everything typed into the demo is lost when it sleeps: that is on purpose.

## API on Render

New > Web Service > this repository, then:

- Language: Docker. Dockerfile path: `deploy/demo/Dockerfile`. Instance type: Free.
- Environment: `WEB_ORIGIN=https://<your-vercel-app>.vercel.app` (no slash at the end).
- Health check path: `/health/live`.

Nothing secret is needed: the AI, Slack, Telegram, email and company lookups all run in mock mode, and the
container makes its own keys at start.

## Web on Vercel

Add New > Project > this repository, then:

- Root directory: `apps/web` (Vercel detects Next.js and pnpm).
- Build command (override): `cd ../.. && pnpm --filter @leadpilot/shared build && pnpm --filter web build`.
- Environment variables:
  - `API_PROXY_TARGET=https://<your-render-service>.onrender.com`
  - `NEXT_PUBLIC_API_URL=https://<your-vercel-app>.vercel.app/api`
  - `NEXT_PUBLIC_DEMO_LOGIN=on`
  - `ENABLE_EXPERIMENTAL_COREPACK=1` (so Vercel uses the pnpm version pinned in `package.json`)
- Add the two `NEXT_PUBLIC_*` variables with the type **Config**, not Secret: Vercel refuses a Secret with a
  public prefix, and the first deploy silently never starts.
- The project name may already be taken as a `.vercel.app` address: check Settings > Domains for the address
  Vercel gave you, and use that one in `NEXT_PUBLIC_API_URL` here and in `WEB_ORIGIN` on Render.

## Why `/api` and `REFRESH_COOKIE_PATH`

The sign-in keeps a refresh token in a `SameSite=Lax` cookie. `vercel.app` and `onrender.com` are different
sites, so a browser would not send that cookie from the web app to the API. The web app therefore forwards
`/api/*` to the API (a Next.js rewrite, `API_PROXY_TARGET`), and the API sets the cookie on `/api/auth`
(`REFRESH_COOKIE_PATH`, already set in the demo Dockerfile), the path the browser actually uses.

## Protection

What the demo has, and what to set up:

- **Only through Vercel.** Make one long random secret (`openssl rand -base64 48`) and set it as
  `PROXY_SECRET` on **Vercel first, then Render** (Vercel sends it, Render then requires it; the
  other order breaks the site until both have it). The web app's `proxy.ts` sends it with every
  `/api` call, together with the visitor's address; the API then answers nothing else except
  `/health`, so nobody can skip Vercel's edge (and its DDoS protection) by calling
  `*.onrender.com` directly, and per-address limits count real visitors.
- **Request limits** (API): 300 requests a minute per person and address, small per-workspace
  allowances for export, re-rating, import and sample leads, sign-in limits per address, and a
  15-minute lock after 10 wrong passwords on one account from any address.
- **The demo account** (`DEMO_ACCOUNT_EMAIL`, set in the demo image) cannot change its password,
  team or workspace, and is never locked, so one visitor cannot close the demo for the others.
- **AI spend:** per-workspace and global daily allowances (`AI_DAILY_RATINGS_*`); past them leads
  are rated by the rules. The demo uses the free mock AI.
- **Browser:** a nonce Content Security Policy (no injected script runs), no framing except the
  public form, HSTS, nosniff.
- **Under attack:** Vercel already filters large floods at its edge on every plan. In the Vercel
  project, Firewall > **Attack Challenge Mode** makes every visitor pass a browser check until you
  turn it off; Firewall rules can also rate limit `/api/auth/login`. Cloudflare in front needs a
  domain of your own (it cannot proxy `*.vercel.app`); with one, point it at Vercel with DNS only,
  as Vercel recommends, and keep Vercel's firewall.
