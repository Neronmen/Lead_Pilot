import { OverviewService } from './overview.service';
import type { TenantPrisma } from '../prisma/tenant-prisma.service';

type Where = { createdAt?: { gte: Date; lt?: Date }; status?: string };

/** A fake workspace with leads on given days; `groupBy` and `count` answer like Postgres would. */
function fakeTenant(leads: { createdAt: Date; tier: string | null; status?: string }[]) {
  const inRange = (where: Where) => (lead: (typeof leads)[number]) =>
    (!where.createdAt ||
      (lead.createdAt >= where.createdAt.gte &&
        (!where.createdAt.lt || lead.createdAt < where.createdAt.lt))) &&
    (!where.status || lead.status === where.status);
  const groupBy = jest.fn(async ({ where }: { where: Where }) => {
    const counts = new Map<string | null, number>();
    for (const lead of leads.filter(inRange(where)))
      counts.set(lead.tier, (counts.get(lead.tier) ?? 0) + 1);
    return [...counts].map(([tier, n]) => ({ tier, infoLevel: null, _count: { _all: n } }));
  });
  const db = {
    lead: {
      groupBy,
      count: jest.fn(async ({ where }: { where: Where }) => leads.filter(inRange(where)).length),
      findMany: jest.fn(async () => []),
    },
    score: { findMany: jest.fn(async () => []) },
  };
  return { tenant: { for: () => db } as unknown as TenantPrisma, db };
}

const NOW = new Date('2026-12-05T15:00:00Z');
const day = (date: string, hour = 10) =>
  new Date(`${date}T${String(hour).padStart(2, '0')}:00:00Z`);

describe('OverviewService', () => {
  it('counts leads per UTC day in the database, exactly, for the last 14 days', async () => {
    const many = Array.from({ length: 6000 }, () => ({
      createdAt: day('2026-12-04'),
      tier: 'HOT',
    }));
    const { tenant, db } = fakeTenant([
      ...many,
      { createdAt: day('2026-12-05', 0), tier: 'JUNK' },
      { createdAt: day('2026-12-05', 23), tier: null },
      { createdAt: day('2026-11-22'), tier: 'WARM' }, // the first of the 14 days
      { createdAt: day('2026-11-21'), tier: 'COLD' }, // one day too old
    ]);
    const overview = await new OverviewService(tenant).get('ws', NOW);

    expect(overview.daily).toHaveLength(14);
    expect(overview.daily[0]).toEqual({
      date: '2026-11-22',
      HOT: 0,
      WARM: 1,
      COLD: 0,
      JUNK: 0,
      unrated: 0,
    });
    // More than the old 5,000-row cap, still exact.
    expect(overview.daily[12]).toMatchObject({ date: '2026-12-04', HOT: 6000 });
    expect(overview.daily[13]).toMatchObject({ date: '2026-12-05', JUNK: 1, unrated: 1 });
    // No lead rows are loaded for the chart.
    expect(db.lead.findMany).toHaveBeenCalledTimes(1); // only the 5 newest Contact now leads
  });

  it('reports how many leads wait in To check, whatever their age', async () => {
    const { tenant } = fakeTenant([
      { createdAt: day('2026-01-01'), tier: 'WARM', status: 'NEEDS_REVIEW' },
      { createdAt: day('2026-12-01'), tier: 'HOT', status: 'NEEDS_REVIEW' },
      { createdAt: day('2026-12-01'), tier: 'HOT', status: 'SCORED' },
    ]);
    const overview = await new OverviewService(tenant).get('ws', NOW);
    expect(overview.needsReview).toBe(2);
  });
});
