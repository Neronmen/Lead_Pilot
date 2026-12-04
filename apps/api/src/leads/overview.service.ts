import { Injectable } from '@nestjs/common';
import type { Overview } from '@leadpilot/shared';
import { personName } from '../common/person-name';
import { TenantPrisma } from '../prisma/tenant-prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ROWS = 5_000;
/** How many days the "leads per day" chart shows. */
const DAYS = 14;

/** The median of numbers (the middle one, or the mean of the two middle ones). */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Numbers for the Overview page (the page itself comes later): the last 30 days of this workspace. */
@Injectable()
export class OverviewService {
  constructor(private readonly tenant: TenantPrisma) {}

  async get(workspaceId: string, now: Date = new Date()): Promise<Overview> {
    const db = this.tenant.for(workspaceId);
    const since = new Date(now.getTime() - 30 * DAY_MS);
    const where = { createdAt: { gte: since } };
    const [byTier, byInfo, firstScores, needsReview] = await Promise.all([
      db.lead.groupBy({ by: ['tier'], where, _count: { _all: true } }),
      db.lead.groupBy({
        by: ['infoLevel'],
        where: { ...where, infoLevel: { not: null } },
        _count: { _all: true },
      }),
      // The first score of each lead (distinct keeps the first row per lead in this order).
      db.score.findMany({
        where: { lead: where },
        orderBy: [{ createdAt: 'asc' }],
        distinct: ['leadId'],
        select: { createdAt: true, lead: { select: { createdAt: true } } },
        take: MAX_ROWS,
      }),
      // All waiting leads, not only the last 30 days: the "To check" queue shows them all.
      db.lead.count({ where: { status: 'NEEDS_REVIEW' } }),
    ]);
    const tiers = { HOT: 0, WARM: 0, COLD: 0, JUNK: 0 };
    let leads = 0;
    let rated = 0;
    for (const row of byTier) {
      leads += row._count._all;
      if (row.tier) {
        tiers[row.tier] += row._count._all;
        rated += row._count._all;
      }
    }
    const levels = { limited: 0, enough: 0, rich: 0 };
    for (const row of byInfo) {
      if (row.infoLevel === 'limited' || row.infoLevel === 'enough' || row.infoLevel === 'rich') {
        levels[row.infoLevel] += row._count._all;
      }
    }
    const waits = firstScores.map((s) =>
      Math.max(0, (s.createdAt.getTime() - s.lead.createdAt.getTime()) / 1000),
    );
    const [daily, latestHot] = await Promise.all([
      this.daily(workspaceId, now),
      db.lead.findMany({
        where: { ...where, tier: 'HOT' },
        orderBy: [{ createdAt: 'desc' }],
        take: 5,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          company: true,
          score: true,
          createdAt: true,
        },
      }),
    ]);
    return {
      daily,
      latestHot: latestHot.map((lead) => ({
        id: lead.id,
        name: personName(lead.firstName, lead.lastName),
        company: lead.company,
        score: lead.score,
        createdAt: lead.createdAt.toISOString(),
      })),
      leads,
      rated,
      needsReview,
      junkPercent: rated === 0 ? null : Math.round((tiers.JUNK / rated) * 1000) / 10,
      medianSecondsToFirstRating: median(waits),
      byTier: tiers,
      byInfoLevel: levels,
    };
  }

  /**
   * Leads per UTC day for the last 14 days (today included), oldest first, split by tier.
   * Postgres counts: one grouped count per day, each a range read of the
   * (workspaceId, createdAt) index, so no lead row is sent to Node and the numbers stay exact
   * however many leads arrive (loading rows and counting here stopped at 5,000).
   */
  private async daily(workspaceId: string, now: Date): Promise<Overview['daily']> {
    const db = this.tenant.for(workspaceId);
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const first = today - (DAYS - 1) * DAY_MS;
    return Promise.all(
      Array.from({ length: DAYS }, async (_, i) => {
        const start = first + i * DAY_MS;
        const counts = await db.lead.groupBy({
          by: ['tier'],
          where: { createdAt: { gte: new Date(start), lt: new Date(start + DAY_MS) } },
          _count: { _all: true },
        });
        const day = {
          date: new Date(start).toISOString().slice(0, 10),
          HOT: 0,
          WARM: 0,
          COLD: 0,
          JUNK: 0,
          unrated: 0,
        };
        for (const row of counts) day[row.tier ?? 'unrated'] += row._count._all;
        return day;
      }),
    );
  }
}
