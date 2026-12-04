import { z } from 'zod';

/**
 * Every environment variable the API reads. Validated once at boot, so a bad
 * config fails fast with a readable message instead of failing mid-request.
 */
/** Never used in production (see the refinements below). */
const DEV_JWT_SECRET = 'leadpilot-dev-only-jwt-secret-not-for-production';

/**
 * Encrypts secrets stored in the database (AES-256-GCM, see CryptoService). Used
 * only when unset in development and tests, so the zero-config demo works; refused
 * in production.
 */
const DEV_ENCRYPTION_KEY = Buffer.alloc(32, 'leadpilot-dev-only-encryption-key').toString('base64');
/** 32 bytes in standard base64 are exactly 43 characters and one `=`. */
const ENCRYPTION_KEY_SHAPE = /^[A-Za-z0-9+/]{43}=$/;

const optionalKey = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().trim().min(10).optional(),
);

export const envSchema = z
  .object({
    // Safe default: an unset NODE_ENV behaves like production (JSON logs, no
    // dev-only packages). .env.example sets "development" for local work.
    NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    // Compared verbatim with the browser's Origin header, so it must be a bare
    // origin: scheme + host (+ port), no path or trailing slash.
    WEB_ORIGIN: z
      .url({ protocol: /^https?$/ })
      // zod still runs refinements after the url check fails, hence canParse.
      .refine((value) => URL.canParse(value) && new URL(value).origin === value, {
        message: 'must be a bare origin such as http://localhost:3000 (no path or trailing slash)',
      })
      .default('http://localhost:3000'),
    // Required: no sensible default, and guessing could point at the wrong database.
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }).default('redis://localhost:6379'),
    // Signs the 15-minute access tokens (HS256). Required in production; in
    // development and tests a fixed dev value keeps the zero-config demo working.
    JWT_ACCESS_SECRET: z.string().min(32).optional(),
    // 32 random bytes, base64 (generate: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))").
    // Required in production. Changing it makes every stored secret unreadable.
    ENCRYPTION_KEY: z.string().optional(),
    // Runs the background workers (scoring pipeline, cleanup jobs) inside this API process.
    // "off" only queues jobs: tests use it, and a second process can do the work.
    QUEUE_WORKERS: z.enum(['on', 'off']).default('on'),
    // Jobs each worker (pipeline, actions) runs at once in this process. Raise it with the database
    // pool and the AI quota in mind; more processes with QUEUE_WORKERS=on also add capacity.
    QUEUE_CONCURRENCY: z.coerce.number().int().min(1).max(100).default(5),
    // Where company info comes from: "mock" (made-up, no network: the demo and tests) or
    // "website" (reads the lead's company homepage, public internet addresses only).
    ENRICHMENT_PROVIDER: z.enum(['mock', 'website']).default('mock'),
    // Whether actions (Slack, Telegram, webhook, HubSpot) really call out: "mock" (default: nothing
    // leaves this machine, the run is recorded as done) or "live" (real calls to public addresses only).
    ACTIONS_MODE: z.enum(['mock', 'live']).default('mock'),
    // How many reverse proxies sit in front of the API (0: none). Needed so the rate limits see each
    // visitor's own address and not the proxy's. Never "true": a client could then spoof its address.
    // "closed": nobody can create a new workspace (invites still work). For private launches and for stopping abuse.
    SIGNUPS: z.enum(['open', 'closed']).default('open'),
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
    // Whether the API documentation (Swagger at /docs) is served. Switch it off for a public deployment.
    API_DOCS: z.enum(['on', 'off']).default('on'),
    // Which AI rates the leads. "auto": Anthropic if ANTHROPIC_API_KEY is set, else OpenAI if
    // OPENAI_API_KEY is set, else the free built-in mock (no key needed: the demo works as is).
    LLM_PROVIDER: z.enum(['auto', 'mock', 'anthropic', 'openai', 'gemini']).default('auto'),
    LLM_MODEL: z.string().trim().min(1).max(100).optional(),
    // Monthly AI spend allowed for a workspace that has set no limit of its own, in US dollars.
    // Leads arrive from the open internet, so "no limit" is never the silent default. 0 = no limit.
    // Calls per minute sent to the real AI from this process. Free tiers are small (Gemini free
    // Flash-Lite: 15 a minute, 500 a day): set a little under the limit so a burst waits instead of
    // being refused. 0 = no pacing.
    LLM_MAX_REQUESTS_PER_MINUTE: z.coerce.number().int().min(0).max(10_000).default(0),
    AI_DEFAULT_MONTHLY_LIMIT_USD: z.coerce.number().min(0).default(5),
    // Fair use of the AI, per day: one workspace's share, and the whole system's (keep it under the AI
    // service's own daily limit). Past either, leads are rated by simple rules. 0 = no limit.
    AI_DAILY_RATINGS_PER_WORKSPACE: z.coerce.number().int().min(0).default(150),
    AI_DAILY_RATINGS_GLOBAL: z.coerce.number().int().min(0).default(400),
    // An empty line in .env ("GEMINI_API_KEY=") means "no key", not an invalid key.
    ANTHROPIC_API_KEY: optionalKey,
    OPENAI_API_KEY: optionalKey,
    GEMINI_API_KEY: optionalKey,
    // Say "true" when the Gemini key is on a PAID tier (which does not train on your data). On the
    // free tier Google may use submitted content, so production without this logs a warning.
    GEMINI_PAID_TIER: z.enum(['true', 'false']).default('false'),
    // Redis key prefix of the queues and rate-limit counters: tests use their own, so they never
    // touch a dev server's jobs or limits.
    QUEUE_PREFIX: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,40}$/)
      .default('bull'),
    // Requests per minute per IP on login, signup and accept invite.
    AUTH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(10),
    // Refresh runs on every page load and tab, so it gets a larger budget.
    AUTH_REFRESH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(60),
    // Invite and resend requests per workspace: they send email, so they are
    // limited per minute and per day (one request is up to 20 addresses).
    INVITE_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(5),
    INVITE_RATE_LIMIT_PER_DAY: z.coerce.number().int().min(1).default(30),
    // Every other API request, per person and address (or per address when signed out), per
    // minute: one script or load test cannot hold the API for everyone. Heavy routes (export,
    // re-rate, import) also have a small per-workspace allowance. 0 turns all of these off.
    API_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(0).default(300),
    // The shared public demo account (deploy/demo). Signed in as it, nobody can change the
    // password, delete the workspace or change the team, so one visitor cannot break the demo
    // for the others. Unset on a real deployment.
    DEMO_ACCOUNT_EMAIL: z.email().optional(),
    // Wrong passwords for one account in 15 minutes, from any address, before its sign-in is
    // locked for the rest of those 15 minutes. 0 turns it off.
    LOGIN_FAILURES_PER_ACCOUNT: z.coerce.number().int().min(0).default(10),
    // A secret the web app's proxy sends with every request (header x-leadpilot-proxy). When set,
    // the API answers only requests that carry it, so nobody can skip the web app's edge and
    // call the API host directly; and it trusts the visitor address the proxy reports.
    PROXY_SECRET: z.string().min(32).optional(),
    // Outgoing email. With no SMTP_HOST the app uses an in-memory mock (demo
    // mode); docker compose runs Mailpit on localhost:1025 for development.
    // The SMTP provider has no authentication or TLS yet: Mailpit only.
    SMTP_HOST: z
      .string()
      .optional()
      .transform((host) => (host ? host : undefined)),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
    // A real mail server needs a login and encryption. "none": Mailpit on this machine; "starttls": port 587
    // (upgrades to TLS, refuses to send without it); "tls": port 465 (encrypted from the start).
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    SMTP_SECURE: z.enum(['none', 'starttls', 'tls']).default('none'),
    EMAIL_FROM: z
      .string()
      .regex(
        /^([^<>@]+ <[^\s<>@]+@[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+)$/,
        'must look like name@host or Name <name@host>',
      )
      .default('LeadPilot <no-reply@leadpilot.local>'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.JWT_ACCESS_SECRET === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET'],
        message: 'is required in production',
      });
    }
    // A value copied from the dev default would make every token forgeable.
    if (env.NODE_ENV === 'production' && env.JWT_ACCESS_SECRET === DEV_JWT_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET'],
        message: 'must not be the development secret in production',
      });
    }
  })
  .superRefine((env, ctx) => {
    // Messages never include the value (it is a secret).
    if (env.ENCRYPTION_KEY === undefined || env.ENCRYPTION_KEY === '') {
      if (env.NODE_ENV === 'production') {
        ctx.addIssue({
          code: 'custom',
          path: ['ENCRYPTION_KEY'],
          message: 'is required in production',
        });
      }
      return;
    }
    if (!ENCRYPTION_KEY_SHAPE.test(env.ENCRYPTION_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['ENCRYPTION_KEY'],
        message: 'must be 32 random bytes in base64 (44 characters): too short or not base64',
      });
    } else if (env.NODE_ENV === 'production' && env.ENCRYPTION_KEY === DEV_ENCRYPTION_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['ENCRYPTION_KEY'],
        message: 'must not be the development key in production',
      });
    }
  })
  .transform((env) => ({
    ...env,
    JWT_ACCESS_SECRET: env.JWT_ACCESS_SECRET ?? DEV_JWT_SECRET,
    ENCRYPTION_KEY: env.ENCRYPTION_KEY ? env.ENCRYPTION_KEY : DEV_ENCRYPTION_KEY,
  }));

export type Env = z.output<typeof envSchema>;

/** Used as `ConfigModule.forRoot({ validate })`. Messages never include values. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return result.data;
}
