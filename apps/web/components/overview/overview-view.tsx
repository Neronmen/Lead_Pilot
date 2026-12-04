'use client';

import type { Overview } from '@leadpilot/shared';
import { BarChart3, PhoneCall } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { canManage, useCurrentMe } from '@/components/app-shell/me-context';
import { InfoTip } from '@/components/guide/info-tip';
import { QuickStart } from '@/components/guide/quick-start';
import { TierGuide } from '@/components/guide/tier-guide';
import { ErrorState, StateView } from '@/components/state-views';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { NO_FILTERS, useLeadsPage } from '@/lib/leads/use-leads';
import { leadsHref, TIER_LOOK, TIER_ORDER } from '@/lib/leads/tiers';
import { toDuration, useOverview } from '@/lib/overview/use-overview';
import { cn } from '@/lib/utils';
import { GetStarted } from './get-started';

const LEVELS = ['rich', 'enough', 'limited'] as const;
const TO_CHECK = { ...NO_FILTERS, status: 'NEEDS_REVIEW' as const };

/**
 * Overview, in the order a newcomer needs it: what LeadPilot does and what to do next (the guide),
 * setup that is still missing, who to contact first, then the numbers that prove it works.
 */
export function OverviewView() {
  const t = useTranslations('overview');
  const tiers = useTranslations('tiers');
  const me = useCurrentMe();
  const overview = useOverview();
  const toCheck = useLeadsPage(TO_CHECK, undefined, 50);

  return (
    <div className="flex flex-col gap-4">
      {overview.data && overview.data.leads > 0 ? (
        <QuickStart
          contactNow={overview.data.byTier.HOT}
          toCheck={toCheck.data?.items.length ?? 0}
        />
      ) : null}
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

      <div className="grid gap-4 lg:grid-cols-2">
        <LatestHot items={data.latestHot} />
        <section
          aria-labelledby="ov-tiers"
          className="flex flex-col gap-2 rounded-xl border border-border bg-card px-[18px] py-4"
        >
          <div>
            <h2 id="ov-tiers" className="text-[15px] font-semibold">
              {t('tiers')}
            </h2>
            <p className="text-[13px] text-muted-foreground">{t('tiersHelp')}</p>
          </div>
          <TierGuide counts={data.byTier} linked />
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Traffic data={data} tierLabel={tierLabel} />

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

const DAY_PARTS = [...TIER_ORDER, 'unrated'] as const;
const DAY_COLOR: Record<(typeof DAY_PARTS)[number], string> = {
  HOT: TIER_LOOK.HOT.fill,
  WARM: TIER_LOOK.WARM.fill,
  COLD: TIER_LOOK.COLD.fill,
  JUNK: TIER_LOOK.JUNK.fill,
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

/** The newest "Contact now" leads, each a link to its page: the people to call first. */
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
        <div className="flex items-center gap-2">
          <h2 id="ov-radar" className="flex items-center gap-1.5 text-[15px] font-semibold">
            <PhoneCall className="size-4 text-accent-text" aria-hidden />
            {t('radar')}
          </h2>
          <InfoTip label={t('scoreTipLabel')} title={t('scoreTipTitle')}>
            <p>{t('scoreTip')}</p>
          </InfoTip>
        </div>
        <p className="text-[13px] text-muted-foreground">{t('radarHelp')}</p>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t('radarEmpty')}</p>
      ) : (
        <>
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
          <Link
            href={leadsHref('HOT')}
            className="text-[13px] text-accent-text underline underline-offset-2"
          >
            {t('openContactNow')}
          </Link>
        </>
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
