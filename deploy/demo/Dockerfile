# The free public demo's API: the API, PostgreSQL and Redis in one container (Render free plan, 512 MB).
# See docs/deploy-free.md. The database lives inside the container and is seeded with the demo workspace
# on every start, so the demo is always fresh. Not for real customers: use deploy/docker-compose.yml.
#   docker build -f deploy/demo/Dockerfile -t leadpilot-demo .
FROM node:24-alpine

RUN apk add --no-cache postgresql redis \
 && corepack enable

WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile \
 && pnpm --filter @leadpilot/shared build \
 && pnpm --filter api db:generate \
 && pnpm --filter api build \
 && cd apps/api && ./node_modules/.bin/tsc -p tsconfig.build.json --outDir dist-seed --incremental false

COPY deploy/demo/start.sh /start.sh
RUN chmod +x /start.sh && chown -R 1000:1000 /repo

# TRUST_PROXY=1: the host's load balancer is the one proxy we trust. Its own address would
# otherwise be every visitor's, so one person could use up the sign-in limit for all of them;
# trusting only that one hop means a visitor cannot fake their address with X-Forwarded-For.
# PostgreSQL refuses to run as root: run everything as "node" (uid 1000).
USER 1000
ENV NODE_ENV=production \
    NODE_OPTIONS=--max-old-space-size=320 \
    QUEUE_WORKERS=on \
    LLM_PROVIDER=mock \
    ACTIONS_MODE=mock \
    ENRICHMENT_PROVIDER=mock \
    SIGNUPS=closed \
    API_DOCS=off \
    REFRESH_COOKIE_PATH=/api/auth \
    AUTH_RATE_LIMIT_PER_MINUTE=60 \
    DEMO_ACCOUNT_EMAIL=demo@leadpilot-demo.com \
    TRUST_PROXY=1
EXPOSE 10000
CMD ["/start.sh"]
