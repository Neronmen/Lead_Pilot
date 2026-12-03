'use client';

import type { Overview } from '@leadpilot/shared';
import { BarChart3, Flame } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { canManage, useCurrentMe } from '@/components/app-shell/me-context';
import { ErrorState, StateView } from '@/components/state-views';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toDuration, useOverview } from '@/lib/overview/use-overview';
import { cn } from '@/lib/utils';
import { GetStarted } from './get-started';

const TIERS = ['HOT', 'WARM', 'COLD', 'JUNK'] as const;
const LEVELS = ['rich', 'enough', 'limited'] as const;

const TIER_BAR: Record<(typeof TIERS)[number], string> = {
  HOT: 'bg-primary',
  WARM: 'bg-warm',
  COLD: 'bg-cold',
  JUNK: 'bg-junk',
};

/** Overview: what LeadPilot did for you in the last 30 days (the proof of value). */
export function OverviewView() {
  const t = useTranslations('overview');
  const tiers = useTranslations('tiers');
  const me = useCurrentMe();
  const overview = useOverview();

  return (
    <div className="flex flex-col gap-4">
      {canManage(me.role) ? <GetStarted /> : null}
      {overview.isPending ? (
        <div className="grid gap-3 sm:grid-cols-3" role="status" aria-label={t('loading')}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : overview.isError ? (
        <section className="rounded-xl border border-border bg-card">
          <ErrorState title={t('loadTitle')} body={t('loadBody')}>
            <Button variant="outline" onClick={() => void overview.refetch()}>
              {t('retry')}
            </Button>
          </ErrorState>
        </section>
      ) : overview.data.leads === 0 ? (
        <section className="rounded-xl border border-border bg-card">
          <StateView icon={BarChart3} tone="accent" title={t('empty.title')} body={t('empty.body')}>
            {canManage(me.role) ? (
              <Link href="/settings/sources" className={cn(buttonVariants(), 'mt-1')}>
                {t('empty.cta')}
              </Link>
            ) : null}
          </StateView>
        </section>
      ) : (
        <Numbers data={overview.data} tierLabel={(tier) => tiers(tier)} />
      )}
    </div>
  );
}

function Numbers({
  data,
  tierLabel,
}: {
  data: Overview;
  tierLabel: (tier: 'HOT' | 'WARM' | 'COLD' | 'JUNK') => string;
}) {
  const t = useTranslations('overview');
  const time = useTranslations('overview.time');
  const levels = useTranslations('leadDetail.infoLevel');
  const duration =
    data.medianSecondsToFirstRating === null ? null : toDuration(data.medianSecondsToFirstRating);
  const totalTier = TIERS.reduce((sum, tier) => sum + data.byTier[tier], 0);
  const totalLevel = LEVELS.reduce((sum, level) => sum + data.byInfoLevel[level], 0);

  return (
    <>
      <section aria-label={t('kpiLabel')} className="grid gap-3 sm:grid-cols-3">
        <Kpi
          accent
          label={t('kpi.leads')}
          value={String(data.leads)}
          help={t('kpi.leadsHelp', { rated: data.rated })}
        />
        <Kpi
          label={t('kpi.junk')}
          value={data.junkPercent === null ? '–' : `${Math.round(data.junkPercent)}%`}
          help={t('kpi.junkHelp')}
        />
        <Kpi
          label={t('kpi.time')}
          value={duration === null ? '–' : time(duration.unit, { n: duration.n })}
          help={t('kpi.timeHelp')}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Traffic data={data} tierLabel={tierLabel} />
        <LatestHot items={data.latestHot} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section
          aria-labelledby="ov-tiers"
          className="rounded-xl border border-border bg-card px-[18px] py-4"
        >
          <h2 id="ov-tiers" className="label-caps text-muted-foreground">
            {t('tiers')}
          </h2>
          <ul className="mt-3 flex flex-col gap-2.5">
            {TIERS.map((tier) => (
              <Bar
                key={tier}
                label={tierLabel(tier)}
                count={data.byTier[tier]}
                total={totalTier}
                color={TIER_BAR[tier]}
              />
            ))}
          </ul>
          <Link
            href="/leads"
            className="mt-3 inline-block text-[13px] text-accent-text underline underline-offset-2"
          >
            {t('openLeads')}
          </Link>
        </section>

        <section
          aria-labelledby="ov-info"
          className="rounded-xl border border-border bg-card px-[18px] py-4"
        >
          <h2 id="ov-info" className="label-caps text-muted-foreground">
            {t('info')}
          </h2>
          <p className="text-[13px] text-muted-foreground">{t('infoHelp')}</p>
          <ul className="mt-3 flex flex-col gap-2.5">
            {LEVELS.map((level) => (
              <Bar
                key={level}
                label={levels(level)}
                count={data.byInfoLevel[level]}
                total={totalLevel}
                color="bg-accent-text"
              />
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function Kpi({
  label,
  value,
  help,
  accent = false,
}: {
  label: string;
  value: string;
  help: string;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        'relative flex flex-col gap-1.5 overflow-hidden rounded-xl border border-border bg-card px-[18px] py-4',
        accent && 'border-accent-line',
      )}
    >
      <span className="label-caps text-muted-foreground">{label}</span>
      <span
        className={cn(
          'font-heading text-4xl font-semibold tracking-tight tabular-nums',
          accent && 'text-accent-text',
        )}
      >
        {value}
      </span>
      <span className="text-xs text-muted-foreground">{help}</span>
    </div>
  );
}

const DAY_PARTS = [...TIERS, 'unrated'] as const;
const DAY_COLOR: Record<(typeof DAY_PARTS)[number], string> = {
  ...TIER_BAR,
  unrated: 'bg-border-strong',
};

/** Leads per day for the last 14 days, one stacked column per day (a table for screen readers). */
function Traffic({
  data,
  tierLabel,
}: {
  data: Overview;
  tierLabel: (tier: 'HOT' | 'WARM' | 'COLD' | 'JUNK') => string;
}) {
  const t = useTranslations('overview');
  const format = useFormatter();
  const label = (part: (typeof DAY_PARTS)[number]) =>
    part === 'unrated' ? t('unrated') : tierLabel(part);
  const totals = data.daily.map((day) => DAY_PARTS.reduce((sum, part) => sum + day[part], 0));
  const max = Math.max(1, ...totals);
  const short = (date: string) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });

  return (
    <section
      aria-labelledby="ov-traffic"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card px-[18px] py-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="ov-traffic" className="label-caps text-muted-foreground">
            {t('traffic')}
          </h2>
          <p className="text-[13px] text-muted-foreground">{t('trafficHelp')}</p>
        </div>
        <span className="label-caps flex items-center gap-1.5 text-muted-foreground">
          <span className="live-dot size-1.5 rounded-full bg-signal" aria-hidden />
          {t('live')}
        </span>
      </div>
      <div className="relative" aria-hidden>
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="border-t border-dashed border-border" />
          ))}
        </div>
        <div className="relative flex h-40 items-end gap-1.5">
          {data.daily.map((day, i) => (
            <div
              key={day.date}
              title={`${short(day.date)}: ${totals[i]}`}
              className="group flex h-full flex-1 flex-col justify-end"
            >
              <div
                className="flex flex-col-reverse overflow-hidden rounded-t-[3px] transition-opacity group-hover:opacity-80"
                style={{ height: `${(totals[i]! / max) * 100}%` }}
              >
                {DAY_PARTS.map((part) =>
                  day[part] > 0 ? (
                    <div
                      key={part}
                      className={DAY_COLOR[part]}
                      style={{ height: `${(day[part] / totals[i]!) * 100}%` }}
                    />
                  ) : null,
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-between font-mono text-[11px] text-muted-foreground" aria-hidden>
        <span>{data.daily[0] ? short(data.daily[0].date) : ''}</span>
        <span>{data.daily.at(-1) ? short(data.daily.at(-1)!.date) : ''}</span>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground" aria-hidden>
        {DAY_PARTS.map((part) => (
          <li key={part} className="flex items-center gap-1.5">
            <span className={cn('size-2.5 rounded-[2px]', DAY_COLOR[part])} />
            {label(part)}
          </li>
        ))}
      </ul>
      <table className="sr-only">
        <caption>{t('trafficTable')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('day')}</th>
            {DAY_PARTS.map((part) => (
              <th key={part} scope="col">
                {label(part)}
              </th>
            ))}
            <th scope="col">{t('total')}</th>
          </tr>
        </thead>
        <tbody>
          {data.daily.map((day, i) => (
            <tr key={day.date}>
              <th scope="row">{short(day.date)}</th>
              {DAY_PARTS.map((part) => (
                <td key={part}>{day[part]}</td>
              ))}
              <td>{totals[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** The newest Hot leads, each a link to its page: the ones that need a person now. */
function LatestHot({ items }: { items: Overview['latestHot'] }) {
  const t = useTranslations('overview');
  const format = useFormatter();
  const now = new Date();
  return (
    <section
      aria-labelledby="ov-radar"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card px-[18px] py-4"
    >
      <div>
        <h2 id="ov-radar" className="label-caps flex items-center gap-1.5 text-accent-text">
          <Flame className="size-3.5" aria-hidden />
          {t('radar')}
        </h2>
        <p className="text-[13px] text-muted-foreground">{t('radarHelp')}</p>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t('radarEmpty')}</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {items.map((lead) => (
            <li key={lead.id}>
              <Link
                href={`/leads/${lead.id}`}
                className="flex min-h-11 items-center gap-3 rounded-lg border-l-2 border-l-primary px-2 py-2 transition-colors hover:bg-hover"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{lead.name ?? t('noName')}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {[lead.company, format.relativeTime(new Date(lead.createdAt), now)]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                {lead.score === null ? null : (
                  <span className="font-mono text-sm text-accent-text tabular-nums">
                    {t('score', { score: lead.score })}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Bar({
  label,
  count,
  total,
  color,
}: {
  label: string;
  count: number;
  total: number;
  color: string;
}) {
  const percent = total === 0 ? 0 : Math.round((count / total) * 100);
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between text-[13px]">
        <span>{label}</span>
        <span className="tabular-nums text-muted-foreground">{`${count} · ${percent}%`}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-raised" aria-hidden>
        <div className={cn('h-full rounded-full', color)} style={{ width: `${percent}%` }} />
      </div>
    </li>
  );
}
