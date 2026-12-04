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
