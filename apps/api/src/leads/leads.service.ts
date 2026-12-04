import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ErrorCode,
  type LeadDetail,
  type LeadList,
  type LeadListItem,
  type ListLeadsQuery,
} from '@leadpilot/shared';
import { DomainError } from '../common/errors/domain-error';
import { EnrichmentService } from '../enrichment/enrichment.service';
import type { Prisma } from '../generated/prisma/client';
import { TenantPrisma } from '../prisma/tenant-prisma.service';

/**
 * Which AI rated a lead (and what it cost) is ours to know, not the customer's: older timeline entries
 * still carry it in their stored payload, so it is dropped on the way out.
 */
function withoutVendor(payload: Record<string, unknown>): Record<string, unknown> {
  const { provider: _provider, model: _model, costUsd: _cost, ...rest } = payload;
  return rest;
}

/** A cell that a spreadsheet would run as a formula (=, +, -, @) is shown as text: CSV injection. */
function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** The most leads one export holds. */
const EXPORT_LIMIT = 10_000;

/** The newest events shown on a lead's timeline. */
const TIMELINE_LIMIT = 200;

const LIST_INCLUDE = {
  source: { select: { id: true, name: true, type: true } },
  owner: { select: { user: { select: { id: true, name: true } } } },
  possibleDuplicateOf: { select: { id: true, firstName: true, lastName: true, email: true } },
} satisfies Prisma.LeadInclude;

type ListRow = Prisma.LeadGetPayload<{ include: typeof LIST_INCLUDE }>;

const fullName = (first: string | null, last: string | null) =>
  [first, last].filter(Boolean).join(' ') || null;

function toItem(row: ListRow, submissions: number): LeadListItem {
  return {
    id: row.id,
    name: fullName(row.firstName, row.lastName),
    email: row.email,
    phone: row.phone,
    company: row.company,
    country: row.country,
    isFreeMail: row.isFreeMail,
    status: row.status,
    tier: row.tier,
    score: row.score,
    confidence: row.confidence,
    infoLevel: (row.infoLevel as LeadListItem['infoLevel']) ?? null,
    reviewReason: (row.reviewReason as LeadListItem['reviewReason']) ?? null,
    outcome: row.outcome,
    source: row.source,
    owner: row.owner ? { id: row.owner.user.id, name: row.owner.user.name } : null,
    submissions: Math.max(1, submissions),
    possibleDuplicateOf: row.possibleDuplicateOf
      ? {
          id: row.possibleDuplicateOf.id,
          name: fullName(row.possibleDuplicateOf.firstName, row.possibleDuplicateOf.lastName),
          email: row.possibleDuplicateOf.email,
        }
      : null,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class LeadsService {
  constructor(
    private readonly tenant: TenantPrisma,
    private readonly enrichment: EnrichmentService,
  ) {}

  async list(workspaceId: string, query: ListLeadsQuery): Promise<LeadList> {
    const db = this.tenant.for(workspaceId);
    const where: Prisma.LeadWhereInput = {
      status: query.status,
      tier: query.tier,
      sourceId: query.sourceId,
      isFreeMail: query.freeMail === undefined ? undefined : query.freeMail === 'true',
    };
    if (query.q) {
      // Prisma's `contains` does NOT escape LIKE wildcards, so "%" and "_" typed
      // in the box would match everything: put a backslash in front of them.
      const escaped = query.q.replace(/[\\%_]/g, '\\$&');
      const search = { contains: escaped, mode: 'insensitive' as const };
      where.OR = [
        { email: search },
        { firstName: search },
        { lastName: search },
        { company: search },
        { phone: search },
      ];
    }
    // Ids are time-ordered (UUIDv7), so id order is date order and a stable cursor.
    const rows = await db.lead.findMany({
      where,
      orderBy: { id: query.order === 'oldest' ? 'asc' : 'desc' },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      include: LIST_INCLUDE,
    });
    const page = rows.slice(0, query.limit);
    // Each submission leaves one "ingested" event: more than one means later ones were merged in.
    const submitted = await db.leadEvent.groupBy({
      by: ['leadId'],
      where: { type: 'ingested', leadId: { in: page.map((row) => row.id) } },
      _count: { _all: true },
    });
    const submissions = new Map(submitted.map((row) => [row.leadId, row._count._all]));
    return {
      items: page.map((row) => toItem(row, submissions.get(row.id) ?? 1)),
      nextCursor: rows.length > query.limit ? page[page.length - 1]!.id : null,
    };
  }

  /** Every lead of the workspace (newest first, at most EXPORT_LIMIT) as CSV text. */
  async exportCsv(workspaceId: string): Promise<string> {
    const db = this.tenant.for(workspaceId);
    const rows = await db.lead.findMany({
      orderBy: { id: 'desc' },
      take: EXPORT_LIMIT,
      include: { source: { select: { name: true } } },
    });
    const head = [
      'created_at',
      'first_name',
      'last_name',
      'email',
      'phone',
      'company',
      'country',
      'source',
      'status',
      'tier',
      'score',
      'outcome',
      'tags',
      'message',
    ];
    const lines = [head.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.createdAt.toISOString(),
          r.firstName,
          r.lastName,
          r.email,
          r.phone,
          r.company,
          r.country,
          r.source.name,
          r.status,
          r.tier,
          r.score,
          r.outcome,
          r.tags.join(';'),
          r.message,
        ]
          .map(csvCell)
          .join(','),
      );
    }
    return lines.join('\r\n') + '\r\n';
  }

  /** One lead with its timeline and the AI's latest answer. Another workspace's lead is a 404. */
  async detail(workspaceId: string, id: string): Promise<LeadDetail> {
    const db = this.tenant.for(workspaceId);
    const row = await db.lead.findUnique({ where: { id }, include: LIST_INCLUDE });
    if (!row) throw new DomainError(ErrorCode.NOT_FOUND, 'Lead not found', HttpStatus.NOT_FOUND);
    // Everything below depends only on the lead row, so it runs in one round of parallel queries.
    const [events, score, submissions, company, setter] = await Promise.all([
      db.leadEvent.findMany({
        where: { leadId: id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: TIMELINE_LIMIT,
      }),
      db.score.findFirst({
        where: { leadId: id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      db.leadEvent.count({ where: { leadId: id, type: 'ingested' } }),
      row.domain ? this.enrichment.cached(row.domain) : null,
      row.outcomeSetBy
        ? db.membership.findFirst({
            where: { userId: row.outcomeSetBy },
            select: { user: { select: { id: true, name: true } } },
          })
        : null,
    ]);
    const outcomeSetBy = row.outcomeSetBy
      ? { id: row.outcomeSetBy, name: setter?.user.name ?? null }
      : null;
    const output = (score?.output ?? {}) as { reasons?: unknown; suggestedReply?: unknown };
    return {
      ...toItem(row, submissions),
      domain: row.domain,
      message: row.message,
      budget: row.budget,
      timeline: row.timeline,
      jobTitle: row.jobTitle,
      interest: row.interest,
      outcomeSetBy: outcomeSetBy,
      outcomeSetAt: row.outcomeSetAt ? row.outcomeSetAt.toISOString() : null,
      customFields: (row.customFields ?? {}) as Record<string, unknown>,
      companyInfo: company
        ? { status: company.status, title: company.title, description: company.description }
        : null,
      latestScore: score
        ? {
            id: score.id,
            ratedWithoutAi: score.isFallback,
            reasons: Array.isArray(output.reasons) ? output.reasons.map(String) : [],
            suggestedReply:
              typeof output.suggestedReply === 'string' ? output.suggestedReply : null,
            createdAt: score.createdAt.toISOString(),
          }
        : null,
      events: events.map((event) => ({
        id: event.id,
        type: event.type,
        payload: withoutVendor((event.payload ?? {}) as Record<string, unknown>),
        createdAt: event.createdAt.toISOString(),
      })),
    };
  }
}
