import type { BrowserContext, Route } from '@playwright/test';

export const API = 'http://localhost:3999';
export const APP = 'http://localhost:3100';

export type Role = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface MockRule {
  id: string;
  name: string;
  order: number;
  conditions: {
    match: 'all' | 'any';
    conditions: {
      field: string;
      key?: string;
      op: string;
      value: string | number | boolean | string[];
    }[];
  };
  actions: Record<string, unknown>[];
  enabled: boolean;
  alwaysRun: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MockIntegration {
  id: string;
  type: 'SLACK' | 'TELEGRAM' | 'WEBHOOK' | 'HUBSPOT' | 'EMAIL';
  name: string;
  enabled: boolean;
  status: 'connected' | 'needs_attention' | 'paused';
  lastError: string | null;
  lastTestedAt: string | null;
  summary: string | null;
  createdAt: string;
}

export interface MockAction {
  id: string;
  leadId: string;
  ruleId: string | null;
  integrationId: string | null;
  type: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'DEAD';
  attempts: number;
  lastError: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface MockOptions {
  role?: Role;
  name?: string | null;
  /** What the refresh endpoint answers: a session, "expired" (401) or "down" (503). */
  refresh?: 'ok' | 'expired' | 'down';
  /** How long a refresh takes, so two tabs can overlap. */
  refreshDelayMs?: number;
  /** The viewer is the only person in the workspace. */
  alone?: boolean;
}

/** A fake API for one browser context (all its tabs share it, like the real one). */
export class MockApi {
  role: Role;
  refresh: NonNullable<MockOptions['refresh']>;
  refreshCalls = 0;
  /** Times a refresh started while another was still running (the race the cross-tab lock prevents). */
  overlaps = 0;
  logoutCalls = 0;
  patches: unknown[] = [];
  /** Every API call, in order, so a test can check what was (and was not) sent. Fake values only. */
  requests: { method: string; path: string; body: unknown }[] = [];
  /** Per-test answers by "METHOD /path"; returning null falls back to the default. */
  answers = new Map<string, (body: unknown) => { status: number; body?: unknown } | null>();
  /** Wait this long (ms) before answering "METHOD /path": for loading states. */
  delays = new Map<string, number>();
  /** The workspace's people and pending invites, changed by the Team calls. */
  team: {
    id: string;
    userId: string;
    name: string | null;
    email: string;
    role: Role;
    lastActiveAt: string | null;
    joinedAt: string;
    openLeads: number;
  }[] = [];
  pending: {
    id: string;
    email: string;
    role: 'ADMIN' | 'MEMBER';
    invitedBy: { id: string; name: string | null } | null;
    expiresAt: string;
    createdAt: string;
  }[] = [];
  /** Lead sources, changed by the Sources calls. */
  sources: MockSource[] = [];
  /** Leads, newest first. */
  leads: MockLead[] = [];
  /** False shows the "confirm your email" banner. */
  emailVerified = true;
  /** Change history entries, newest first (the mock serves them two at a time). */
  history: {
    id: string;
    createdAt: string;
    area: string;
    action: string;
    entityType: string;
    entityId: string | null;
    actor: { id: string; name: string | null; email: string | null } | null;
    before: Record<string, string | number | boolean | null> | null;
    after: Record<string, string | number | boolean | null> | null;
  }[] = [];
  /** What `GET /overview` answers. */
  overview = {
    leads: 120,
    rated: 118,
    /** The two NEEDS_REVIEW leads below. */
    needsReview: 2,
    junkPercent: 18.6,
    medianSecondsToFirstRating: 12,
    byTier: { HOT: 41, WARM: 33, COLD: 22, JUNK: 22 },
    byInfoLevel: { limited: 20, enough: 60, rich: 38 },
    /** 14 fixed days (the numbers are made up and add up to nothing in particular). */
    daily: Array.from({ length: 14 }, (_, i) => ({
      date: `2026-03-${String(i + 1).padStart(2, '0')}`,
      HOT: (i * 7) % 5,
      WARM: (i * 3) % 4,
      COLD: (i * 5) % 3,
      JUNK: i % 2,
      unrated: i === 13 ? 1 : 0,
    })),
    latestHot: [
      {
        id: 'lead-hot-1',
        name: 'Mia Tran',
        company: 'Acme Logistics',
        score: 92,
        createdAt: '2026-03-14T08:30:00.000Z',
      },
      {
        id: 'lead-hot-2',
        name: null,
        company: 'Northwind Freight',
        score: 81,
        createdAt: '2026-03-13T15:05:00.000Z',
      },
    ],
  };
  /** Routing rules in order, changed by the Routing calls. */
  rules: MockRule[] = [];
  /** Connected tools; `failTest` makes "Send test message" fail with that code. */
  integrations: MockIntegration[] = [];
  failTest: string | null = null;
  /** What the rules did, per lead id. */
  actions: Record<string, MockAction[]> = {};
  /** The saved ideal customer (null: never saved). */
  rubric: {
    industries: string[];
    companySizes: string[];
    countries: string[];
    budgetSignals: string[];
    disqualifiers: string[];
    notes: string | null;
  } | null = null;
  private running = 0;
  private readonly name: string | null;
  private readonly delay: number;
  /** The language saved on the account (null: follow the workspace). */
  locale: 'en' | 'vi' | null = null;
  /** The workspace's language: set when a workspace is created. */
  workspaceLocale: 'en' | 'vi' = 'en';

  constructor(options: MockOptions = {}) {
    this.role = options.role ?? 'OWNER';
    this.name = options.name === undefined ? 'Daniel Park' : options.name;
    this.refresh = options.refresh ?? 'ok';
    this.delay = options.refreshDelayMs ?? 0;
    this.resetTeam(options.alone === true);
    this.resetSources();
  }

  /** Two sources (one working, one quiet) and a few leads, from the first source. */
  private resetSources() {
    const days = (d: number) => new Date(Date.now() - d * 86400_000).toISOString();
    this.sources = [
      {
        id: 'dddddddd-0000-4000-8000-000000000001',
        name: 'Zapier – website leads',
        type: 'WEBHOOK',
        enabled: true,
        apiKeyPrefix: 'a1b2c3d4',
        hmacEnabled: false,
        formEnabled: false,
        createdAt: days(60),
        leadsLast30Days: 487,
        lastLeadAt: days(0),
        last30Days: {
          readiness: {
            accepted: 548,
            sends: ['name', 'email', 'phone'],
            missing: ['company', 'message', 'budget', 'timeline', 'jobTitle'],
          },
          received: 560,
          created: 487,
          merged: 61,
          rejected: 12,
          replayed: 4,
          topRejections: [
            { reason: 'disposable_email', count: 7 },
            { reason: 'invalid_phone', count: 3 },
            { reason: 'contact_required', count: 2 },
          ],
        },
      },
      {
        id: 'dddddddd-0000-4000-8000-000000000002',
        name: 'Livestorm',
        type: 'WEBHOOK',
        enabled: true,
        apiKeyPrefix: 'e5f6a7b8',
        hmacEnabled: true,
        formEnabled: false,
        createdAt: days(90),
        leadsLast30Days: 2,
        lastLeadAt: days(20),
        last30Days: {
          readiness: {
            accepted: 2,
            sends: ['name', 'email', 'company', 'message'],
            missing: ['phone', 'budget', 'timeline', 'jobTitle'],
          },
          received: 2,
          created: 2,
          merged: 0,
          rejected: 0,
          replayed: 0,
          topRejections: [],
        },
      },
    ];
    const lead = (
      n: number,
      name: string | null,
      email: string,
      company: string | null,
      sourceIndex: number,
      over: Partial<MockLead> = {},
    ): MockLead => ({
      id: `eeeeeeee-0000-4000-8000-0000000000${String(90 - n).padStart(2, '0')}`,
      name,
      email,
      phone: null,
      company,
      country: null,
      isFreeMail: false,
      status: 'SCORED',
      tier: 'WARM',
      score: 60,
      confidence: 0.8,
      infoLevel: 'enough',
      reviewReason: null,
      outcome: 'NONE',
      source: {
        id: this.sources[sourceIndex]!.id,
        name: this.sources[sourceIndex]!.name,
        type: 'WEBHOOK',
      },
      owner: null,
      submissions: 1,
      possibleDuplicateOf: null,
      createdAt: new Date(Date.now() - n * 3600_000).toISOString(),
      ...over,
    });
    this.leads = [
      lead(1, 'Ann Lee', 'ann.lee@brightpath.io', 'Brightpath', 0, {
        submissions: 3,
        tier: 'HOT',
        score: 88,
        confidence: 0.91,
      }),
      lead(2, 'Nguyễn Văn An', 'an@acme.vn', 'Acme Vietnam', 0, {
        status: 'NEEDS_REVIEW',
        tier: 'WARM',
        score: 58,
        confidence: 0.42,
        infoLevel: 'enough',
        reviewReason: 'low_confidence',
      }),
      lead(3, null, 'sam@gmail.com', null, 1, {
        isFreeMail: true,
        status: 'NEEDS_REVIEW',
        tier: 'COLD',
        score: 30,
        confidence: 0.35,
        infoLevel: 'limited',
        reviewReason: 'limited_info',
        possibleDuplicateOf: {
          id: 'eeeeeeee-0000-4000-8000-000000000001',
          name: 'Ann Lee',
          email: 'ann.lee@brightpath.io',
        },
      }),
      lead(5, 'Priya Shah', 'priya@northwind.com', 'Northwind', 0, {
        status: 'ROUTED',
        tier: 'HOT',
        score: 92,
        confidence: 0.95,
      }),
      lead(8, 'Tom Becker', 'tom@becker.de', 'Becker GmbH', 1, {
        status: 'FAILED',
        tier: null,
        score: null,
        confidence: null,
      }),
    ];
  }

  /** Four people (or one) and two pending invites, from the viewer's side. */
  private resetTeam(alone: boolean) {
    const hours = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
    const person = (
      n: number,
      name: string | null,
      email: string,
      role: Role,
      active: string | null,
    ) => ({
      id: `aaaaaaaa-0000-4000-8000-00000000000${n}`,
      userId: `bbbbbbbb-0000-4000-8000-00000000000${n}`,
      name,
      email,
      role,
      lastActiveAt: active,
      joinedAt: hours(500),
      openLeads: n === 4 ? 14 : n === 3 ? 6 : 0,
    });
    const viewer = {
      ...person(1, this.name, 'daniel@northstargrowth.com', this.role, new Date().toISOString()),
      userId: '11111111-1111-4111-8111-111111111111',
    };
    const others =
      this.role === 'OWNER'
        ? []
        : [person(2, 'Mia Johnson', 'mia@northstargrowth.com', 'OWNER', hours(3))];
    this.team = alone
      ? [viewer]
      : [
          ...others.slice(0, 1),
          viewer,
          ...(this.role === 'ADMIN'
            ? []
            : [person(3, 'Linh Tran', 'linh@northstargrowth.com', 'ADMIN', hours(30))]),
          person(4, 'Ethan Brooks', 'ethan.brooks@northstargrowth.com', 'MEMBER', hours(2)),
          person(5, null, 'noah@northstargrowth.com', 'MEMBER', null),
        ];
    const inviter = { id: 'bbbbbbbb-0000-4000-8000-000000000002', name: 'Mia Johnson' };
    this.pending = alone
      ? []
      : [
          {
            id: 'cccccccc-0000-4000-8000-000000000001',
            email: 'olivia@northstargrowth.com',
            role: 'MEMBER',
            invitedBy: inviter,
            expiresAt: new Date(Date.now() + 6 * 86400_000).toISOString(),
            createdAt: hours(24),
          },
          {
            id: 'cccccccc-0000-4000-8000-000000000002',
            email: 'sam@northstargrowth.com',
            role: 'ADMIN',
            invitedBy: inviter,
            expiresAt: new Date(Date.now() + 2 * 86400_000).toISOString(),
            createdAt: hours(120),
          },
        ];
  }

  /** Settings > General can rename it. */
  workspaceName = 'Northstar Growth';

  private me() {
    return {
      user: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'daniel@northstargrowth.com',
        name: this.name,
        locale: this.locale,
        emailVerified: this.emailVerified,
      },
      workspace: {
        id: '22222222-2222-4222-8222-222222222222',
        name: this.workspaceName,
        slug: 'northstar',
        defaultLocale: this.workspaceLocale,
        currency: 'USD',
        timezone: 'UTC',
        defaultCountry: null,
      },
      role: this.role,
    };
  }

  private async handle(route: Route) {
    const request = route.request();
    const origin = (await request.allHeaders()).origin ?? APP;
    const cors = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'content-type,authorization,accept',
      'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    };
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, headers: cors, contentType: 'application/json', json: body });
    const path = new URL(request.url()).pathname;

    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

    let sent: unknown;
    try {
      sent = request.postDataJSON();
    } catch {
      sent = undefined;
    }
    this.requests.push({ method: request.method(), path, body: sent });
    const wait = this.delays.get(`${request.method()} ${path}`);
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    const answer = this.answers.get(`${request.method()} ${path}`)?.(sent);
    if (answer) {
      return answer.status === 204
        ? route.fulfill({ status: 204, headers: cors })
        : json(answer.status, answer.body);
    }

    const method = request.method();
    if (path === '/members' && method === 'GET') return json(200, this.team);
    const member = /^\/members\/([0-9a-f-]{36})$/.exec(path);
    if (member && method === 'PATCH') {
      const row = this.team.find((m) => m.id === member[1]);
      if (!row) return json(404, { error: { code: 'NOT_FOUND', message: 'x' } });
      row.role = (sent as { role: Role }).role;
      return json(200, row);
    }
    if (member && method === 'DELETE') {
      this.team = this.team.filter((m) => m.id !== member[1]);
      return route.fulfill({ status: 204, headers: cors });
    }
    if (path === '/invites' && method === 'GET') return json(200, this.pending);
    if (path === '/invites' && method === 'POST') {
      const { emails, role } = sent as { emails: string[]; role: 'ADMIN' | 'MEMBER' };
      for (const email of emails) {
        this.pending.unshift({
          id: crypto.randomUUID(),
          email,
          role,
          invitedBy: { id: '11111111-1111-4111-8111-111111111111', name: this.name },
          expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
          createdAt: new Date().toISOString(),
        });
      }
      return json(201, { results: emails.map((email) => ({ email, status: 'invited' })) });
    }
    const invite = /^\/invites\/([0-9a-f-]{36})(\/resend)?$/.exec(path);
    if (invite && method === 'POST') return json(200, { status: 'invited' });
    if (invite && method === 'DELETE') {
      this.pending = this.pending.filter((i) => i.id !== invite[1]);
      return route.fulfill({ status: 204, headers: cors });
    }

    if (path === '/leads' && method === 'GET') {
      const params = new URL(request.url()).searchParams;
      const q = params.get('q')?.toLowerCase();
      const ordered = params.get('order') === 'oldest' ? [...this.leads].reverse() : this.leads;
      const rows = ordered.filter(
        (l) =>
          (!q || [l.name, l.email, l.company].some((v) => v?.toLowerCase().includes(q))) &&
          (!params.get('status') || l.status === params.get('status')) &&
          (!params.get('tier') || l.tier === params.get('tier')) &&
          (!params.get('sourceId') || l.source.id === params.get('sourceId')) &&
          (!params.get('freeMail') || String(l.isFreeMail) === params.get('freeMail')),
      );
      const limit = Number(params.get('limit') ?? 25);
      const start = params.get('cursor')
        ? rows.findIndex((l) => l.id === params.get('cursor')) + 1
        : 0;
      const items = rows.slice(start, start + limit);
      const more = start + limit < rows.length;
      return json(200, { items, nextCursor: more ? items[items.length - 1]!.id : null });
    }
    if (path === '/leads/rescore' && method === 'POST') {
      return json(200, { queued: this.leads.filter((l) => l.status !== 'ROUTED').length });
    }
    const leadRoute = /^\/leads\/([0-9a-f-]{36})(\/review|\/outcome)?$/.exec(path);
    if (leadRoute) {
      const lead = this.leads.find((l) => l.id === leadRoute[1]);
      if (!lead) return json(404, { error: { code: 'NOT_FOUND', message: 'x' } });
      if (leadRoute[2] === '/outcome' && method === 'POST') {
        const { outcome } = sent as { outcome: MockLead['outcome'] };
        lead.outcome = outcome;
        if (outcome === 'BAD') lead.tier = 'JUNK';
        return route.fulfill({ status: 204, headers: cors });
      }
      if (leadRoute[2] && method === 'POST') {
        const body = sent as {
          action: 'approve' | 'override';
          tier?: MockLead['tier'];
          score?: number;
        };
        if (body.action === 'approve' && lead.status !== 'NEEDS_REVIEW') {
          return json(409, { error: { code: 'CONFLICT', message: 'x' } });
        }
        if (body.action === 'override') {
          lead.tier = body.tier ?? lead.tier;
          lead.score = body.score ?? lead.score;
        }
        if (lead.status === 'NEEDS_REVIEW') lead.status = 'SCORED';
        return route.fulfill({ status: 204, headers: cors });
      }
      if (!leadRoute[2] && method === 'GET') {
        const at = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
        return json(200, {
          ...lead,
          domain: lead.isFreeMail ? null : 'acme.com',
          message: lead.isFreeMail
            ? null
            : 'We need a tracking tool for our drivers.\nCan we talk this week?',
          budget: lead.isFreeMail ? null : '$10k-20k',
          timeline: lead.isFreeMail ? null : 'This quarter',
          jobTitle: lead.isFreeMail ? null : 'Head of Logistics',
          interest: null,
          outcomeSetBy:
            lead.outcome === 'NONE'
              ? null
              : { id: '11111111-1111-4111-8111-111111111111', name: 'Daniel Park' },
          outcomeSetAt:
            lead.outcome === 'NONE' ? null : new Date(Date.now() - 5 * 60_000).toISOString(),
          customFields: { budget: '5000' },
          companyInfo: lead.isFreeMail
            ? null
            : {
                status: 'ok',
                title: 'Acme – logistics software',
                description: 'Software for logistics teams.',
              },
          latestScore: lead.tier
            ? {
                id: 'ffffffff-0000-4000-8000-000000000001',
                ratedWithoutAi: false,
                reasons: [
                  'Uses a company email address.',
                  'Names a company.',
                  'Based in a country you target.',
                ],
                suggestedReply:
                  'Hi, thanks for getting in touch. When is a good time for a short call?',
                createdAt: at(30),
              }
            : null,
          events: [
            {
              id: 'a0000000-0000-4000-8000-000000000003',
              type: 'scored',
              payload: { tier: lead.tier?.toLowerCase(), score: lead.score, ratedWithoutAi: false },
              createdAt: at(29),
            },
            {
              id: 'a0000000-0000-4000-8000-000000000002',
              type: 'enriched',
              payload: { domain: 'acme.com', status: 'ok' },
              createdAt: at(30),
            },
            {
              id: 'a0000000-0000-4000-8000-000000000001',
              type: 'ingested',
              payload: {},
              createdAt: at(31),
            },
          ],
        });
      }
    }
    if (path === '/auth/forgot-password' && method === 'POST') {
      return route.fulfill({ status: 204, headers: cors });
    }
    if ((path === '/auth/reset-password' || path === '/auth/verify-email') && method === 'POST') {
      const token = (sent as { token?: string } | undefined)?.token ?? '';
      return token.startsWith('good')
        ? route.fulfill({ status: 204, headers: cors })
        : json(400, { error: { code: 'AUTH_TOKEN_INVALID', message: 'bad link' } });
    }
    if (path === '/auth/resend-verification' && method === 'POST') {
      return route.fulfill({ status: 204, headers: cors });
    }
    if (/^\/sources\/[0-9a-f-]{36}\/import$/.test(path) && method === 'POST') {
      const rows = (sent as { rows: Record<string, string>[] }).rows;
      const bad = rows.filter((r) => !Object.keys(r).some((k) => /mail|phone/i.test(k))).length;
      return json(200, {
        created: rows.length - bad,
        merged: 0,
        rejected: bad,
        reasons: bad ? [{ reason: 'contact_required', count: bad }] : [],
      });
    }
    const formMatch = /^\/v1\/forms\/([0-9a-f-]{36})$/.exec(path);
    if (formMatch) {
      if (formMatch[1]!.endsWith('dead')) {
        return json(404, { error: { code: 'NOT_FOUND', message: 'Form not found' } });
      }
      if (method === 'GET') return json(200, { workspaceName: 'Northstar Growth' });
      return route.fulfill({ status: 204, headers: cors });
    }
    if (path === '/history' && method === 'GET') {
      const params = new URL(request.url()).searchParams;
      const area = params.get('area');
      const before = params.get('before');
      const all = this.history.filter((entry) => !area || entry.area === area);
      const start = before ? Number(before) : 0;
      const page = all.slice(start, start + 2);
      return json(200, {
        entries: page,
        next: start + 2 < all.length ? String(start + 2) : null,
      });
    }
    if (path === '/overview' && method === 'GET') return json(200, this.overview);
    if (/^\/sources\/[0-9a-f-]{36}\/sample-lead$/.test(path) && method === 'POST') {
      return json(201, { leadId: crypto.randomUUID() });
    }
    if (path === '/routing/rules' && method === 'GET') return json(200, this.rules);
    if (path === '/routing/rules' && method === 'POST') {
      const body = sent as Omit<MockRule, 'id' | 'order' | 'createdAt' | 'updatedAt'>;
      const now = new Date().toISOString();
      const rule: MockRule = {
        ...body,
        id: crypto.randomUUID(),
        order: this.rules.length + 1,
        createdAt: now,
        updatedAt: now,
      };
      this.rules.push(rule);
      return json(201, rule);
    }
    if (path === '/routing/rules/order' && method === 'PUT') {
      const { ids } = sent as { ids: string[] };
      this.rules = ids.map((id, i) => ({ ...this.rules.find((r) => r.id === id)!, order: i + 1 }));
      return json(200, this.rules);
    }
    const ruleMatch = /^\/routing\/rules\/([0-9a-f-]{36})$/.exec(path);
    if (ruleMatch) {
      const rule = this.rules.find((r) => r.id === ruleMatch[1]);
      if (!rule) return json(404, { error: { code: 'NOT_FOUND', message: 'Rule not found' } });
      if (method === 'DELETE') {
        this.rules = this.rules.filter((r) => r.id !== rule.id);
        return route.fulfill({ status: 204, headers: cors });
      }
      if (method === 'PATCH') {
        Object.assign(rule, sent, { updatedAt: new Date().toISOString() });
        return json(200, rule);
      }
    }
    if (path === '/routing/test' && method === 'POST') {
      const lead = (sent as { lead: { tier: string | null; score: number | null } }).lead;
      let decidingRuleId: string | null = null;
      const verdicts = this.rules.map((rule) => {
        const base = { ruleId: rule.id, name: rule.name, actions: rule.actions };
        if (!rule.enabled) return { ...base, skipped: 'disabled', matched: false, checks: [] };
        if (decidingRuleId && !rule.alwaysRun) {
          return { ...base, skipped: 'earlier_rule_decided', matched: false, checks: [] };
        }
        const checks = rule.conditions.conditions.map((c) => ({
          field: c.field,
          op: c.op,
          expected: c.value,
          actual: c.field === 'tier' ? lead.tier : lead.score,
          passed:
            c.field === 'tier' && String(lead.tier).toLowerCase() === String(c.value).toLowerCase(),
        }));
        const matched = checks.every((c) => c.passed);
        if (matched && !rule.alwaysRun) decidingRuleId = rule.id;
        return { ...base, skipped: null, matched, checks };
      });
      return json(200, { decidingRuleId, verdicts, dryRun: true });
    }
    if (path === '/integrations' && method === 'GET') return json(200, this.integrations);
    if (path === '/integrations' && method === 'POST') {
      const body = sent as { type: MockIntegration['type']; name: string };
      const row: MockIntegration = {
        id: crypto.randomUUID(),
        type: body.type,
        name: body.name,
        enabled: true,
        status: 'connected',
        lastError: null,
        lastTestedAt: null,
        summary: body.type === 'SLACK' ? 'hooks.slack.com' : null,
        createdAt: new Date().toISOString(),
      };
      this.integrations.push(row);
      const signingSecret = body.type === 'WEBHOOK' ? 'whsec_mock_signing_secret' : null;
      return json(201, { ...row, signingSecret });
    }
    const intMatch = /^\/integrations\/([0-9a-f-]{36})(\/test)?$/.exec(path);
    if (intMatch) {
      const row = this.integrations.find((i) => i.id === intMatch[1]);
      if (!row)
        return json(404, { error: { code: 'NOT_FOUND', message: 'Integration not found' } });
      if (intMatch[2] && method === 'POST') {
        row.lastTestedAt = new Date().toISOString();
        row.lastError = this.failTest;
        row.status = this.failTest ? 'needs_attention' : 'connected';
        return json(200, { ok: this.failTest === null, error: this.failTest });
      }
      if (method === 'DELETE') {
        this.integrations = this.integrations.filter((i) => i.id !== row.id);
        return route.fulfill({ status: 204, headers: cors });
      }
      if (method === 'PATCH') {
        Object.assign(row, sent);
        row.status = row.enabled ? 'connected' : 'paused';
        return json(200, row);
      }
    }
    if (path === '/actions' && method === 'GET') {
      const leadId = new URL(request.url()).searchParams.get('leadId') ?? '';
      return json(200, this.actions[leadId] ?? []);
    }
    const retryMatch = /^\/actions\/([0-9a-f-]{36})\/retry$/.exec(path);
    if (retryMatch && method === 'POST') {
      for (const list of Object.values(this.actions)) {
        const run = list.find((a) => a.id === retryMatch[1]);
        if (run) Object.assign(run, { status: 'PENDING', lastError: null });
      }
      return route.fulfill({ status: 204, headers: cors });
    }
    if (path === '/icp-rubric' && method === 'GET') {
      return json(200, {
        ...(this.rubric ?? {
          industries: [],
          companySizes: [],
          countries: [],
          budgetSignals: [],
          disqualifiers: [],
          notes: null,
        }),
        updatedAt: this.rubric ? new Date().toISOString() : null,
      });
    }
    if (path === '/icp-rubric' && method === 'PUT') {
      this.rubric = sent as NonNullable<typeof this.rubric>;
      return json(200, { ...this.rubric, updatedAt: new Date().toISOString() });
    }
    if (path === '/sources' && method === 'GET') return json(200, this.sources);
    if (path === '/sources' && method === 'POST') {
      const { name, type } = sent as { name: string; type: MockSource['type'] };
      const source: MockSource = {
        id: crypto.randomUUID(),
        name,
        type,
        enabled: true,
        apiKeyPrefix: '0a1b2c3d',
        hmacEnabled: false,
        formEnabled: false,
        createdAt: new Date().toISOString(),
        leadsLast30Days: 0,
        lastLeadAt: null,
        last30Days: {
          received: 0,
          created: 0,
          merged: 0,
          rejected: 0,
          replayed: 0,
          topRejections: [],
          readiness: { accepted: 0, sends: [], missing: [] },
        },
      };
      this.sources.push(source);
      return json(201, {
        source,
        apiKey: 'lp_0a1b2c3d.FAKEfakeFAKEfakeFAKEfakeFAKEfakeFAKEfake123',
      });
    }
    const src = /^\/sources\/([0-9a-f-]{36})(\/api-key|\/hmac-secret)?$/.exec(path);
    if (src) {
      const row = this.sources.find((x) => x.id === src[1]);
      if (!row) return json(404, { error: { code: 'NOT_FOUND', message: 'x' } });
      if (!src[2] && method === 'PATCH') {
        Object.assign(row, sent);
        return json(200, row);
      }
      if (!src[2] && method === 'DELETE') {
        this.sources = this.sources.filter((x) => x.id !== row.id);
        return route.fulfill({ status: 204, headers: cors });
      }
      if (src[2] === '/api-key' && method === 'POST') {
        row.apiKeyPrefix = 'ffeeddcc';
        return json(200, {
          source: row,
          apiKey: 'lp_ffeeddcc.NEWnewNEWnewNEWnewNEWnewNEWnewNEWnewNEW1234',
        });
      }
      if (src[2] === '/hmac-secret' && method === 'POST') {
        row.hmacEnabled = true;
        return json(201, { secret: 'whsec_FAKEfakeFAKEfakeFAKEfakeFAKEfakeFAKEfake123' });
      }
      if (src[2] === '/hmac-secret' && method === 'DELETE') {
        row.hmacEnabled = false;
        return route.fulfill({ status: 204, headers: cors });
      }
    }

    const session = (status = 200) => {
      this.refresh = 'ok'; // the refresh cookie now exists
      return json(status, { accessToken: `token-${this.requests.length}`, expiresIn: 900 });
    };
    if (path === '/auth/login') return session();
    if (path === '/auth/signup') {
      const locale = (sent as { locale?: string } | undefined)?.locale;
      if (locale === 'en' || locale === 'vi') this.workspaceLocale = locale;
      return session(201);
    }
    if (path === '/auth/invites/accept') return session();
    if (path === '/auth/invites/preview') {
      return json(200, {
        workspaceName: 'Northstar Growth',
        inviterName: 'Mia Johnson',
        role: 'MEMBER',
        email: 'ethan.brooks@northstargrowth.com',
        expiresAt: new Date(Date.now() + 6 * 24 * 3600 * 1000).toISOString(),
        accountExists: false,
      });
    }

    if (path === '/auth/refresh') {
      this.refreshCalls++;
      if (this.running > 0) this.overlaps++;
      this.running++;
      try {
        if (this.delay) await new Promise((resolve) => setTimeout(resolve, this.delay));
      } finally {
        this.running--;
      }
      if (this.refresh === 'down')
        return json(503, { error: { code: 'INTERNAL', message: 'down' } });
      if (this.refresh === 'expired')
        return json(401, { error: { code: 'AUTH_SESSION_EXPIRED', message: 'expired' } });
      return json(200, { accessToken: `token-${this.refreshCalls}`, expiresIn: 900 });
    }
    if (path === '/workspace' && request.method() === 'PATCH') {
      const body = request.postDataJSON() as { name?: string };
      if (body.name) this.workspaceName = body.name;
      return json(200, this.me().workspace);
    }
    if (path === '/workspace' && request.method() === 'DELETE') {
      const body = request.postDataJSON() as { confirm: string };
      if (body.confirm !== this.workspaceName) {
        return json(400, { error: { code: 'CONFIRMATION_MISMATCH', message: 'no' } });
      }
      return route.fulfill({ status: 204, headers: cors });
    }
    if (path === '/auth/change-password' && request.method() === 'POST') {
      const body = request.postDataJSON() as { currentPassword: string };
      if (body.currentPassword === 'wrong-password') {
        return json(401, { error: { code: 'AUTH_INVALID_CREDENTIALS', message: 'no' } });
      }
      return json(200, { accessToken: `token-changed-${this.requests.length}`, expiresIn: 900 });
    }
    if (path === '/leads/export' && request.method() === 'GET') {
      return route.fulfill({
        status: 200,
        headers: { ...cors, 'content-type': 'text/csv; charset=utf-8' },
        body: 'created_at,email\n2026-11-03T00:00:00.000Z,ann@acme-test.com\n',
      });
    }
    if (path === '/auth/me' && request.method() === 'GET') return json(200, this.me());
    if (path === '/auth/me' && request.method() === 'PATCH') {
      const body = request.postDataJSON() as { locale: 'en' | 'vi' | null };
      this.patches.push(body);
      this.locale = body.locale;
      return json(200, this.me());
    }
    if (path === '/auth/logout') {
      this.logoutCalls++;
      this.refresh = 'expired';
      return route.fulfill({ status: 204, headers: cors });
    }
    return json(404, { error: { code: 'NOT_FOUND', message: path } });
  }

  async install(context: BrowserContext) {
    await context.route(`${API}/**`, (route) => this.handle(route));
  }
}

export interface MockSource {
  id: string;
  name: string;
  type: 'WEBHOOK' | 'FORM' | 'CSV';
  enabled: boolean;
  apiKeyPrefix: string;
  hmacEnabled: boolean;
  formEnabled: boolean;
  createdAt: string;
  leadsLast30Days: number;
  lastLeadAt: string | null;
  last30Days: {
    received: number;
    created: number;
    merged: number;
    rejected: number;
    replayed: number;
    topRejections: { reason: string; count: number }[];
    readiness: { accepted: number; sends: string[]; missing: string[] };
  };
}

export interface MockLead {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  country: string | null;
  isFreeMail: boolean;
  status: 'NEW' | 'PROCESSING' | 'NEEDS_REVIEW' | 'SCORED' | 'ROUTED' | 'FAILED';
  tier: 'HOT' | 'WARM' | 'COLD' | 'JUNK' | null;
  score: number | null;
  confidence: number | null;
  infoLevel: 'limited' | 'enough' | 'rich' | null;
  reviewReason: 'limited_info' | 'low_confidence' | 'rated_without_ai' | null;
  outcome: 'NONE' | 'CONTACTED' | 'QUALIFIED' | 'WON' | 'LOST' | 'BAD';
  source: { id: string; name: string; type: 'WEBHOOK' | 'FORM' | 'CSV' };
  owner: { id: string; name: string | null } | null;
  submissions: number;
  possibleDuplicateOf: { id: string; name: string | null; email: string | null } | null;
  createdAt: string;
}

export type Theme = 'dark' | 'light';
export type Lang = 'en' | 'vi';

/** Opens a context in the given theme and language, the way a returning visitor has them stored. */
export async function prepare(context: BrowserContext, theme: Theme, lang: Lang) {
  // Nothing but the app and the mock may be reached: anything else is aborted, so a
  // test can never touch a real API. (The most recently added route wins, so this
  // catch-all is added first and `MockApi.install` overrides it for the mock.)
  await context.route(
    (url) =>
      ![new URL(APP).origin, new URL(API).origin].includes(url.origin) &&
      url.protocol.startsWith('http'),
    (route) => route.abort(),
  );
  await context.addCookies([{ name: 'lp_locale', value: lang, url: APP }]);
  await context.addInitScript((value) => {
    try {
      if (!localStorage.getItem('lp-theme')) localStorage.setItem('lp-theme', value);
    } catch {
      // storage can be blocked; the default (dark) then applies
    }
  }, theme);
}
