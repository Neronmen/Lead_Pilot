'use client';

import type { LeadListItem, LeadStatus, LeadTier } from '@leadpilot/shared';
import { ChevronLeft, ChevronRight, Plug, Search, SearchX, Users } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { canManage, useCurrentMe } from '@/components/app-shell/me-context';
import { ErrorState, StateView } from '@/components/state-views';
import { InfoTip } from '@/components/guide/info-tip';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { TierBadge } from './tier-badge';
import { TierTabs } from './tier-tabs';
import { parseTier } from '@/lib/leads/tiers';
import { hasFilters, NO_FILTERS, useLeadsPage, type LeadFilters } from '@/lib/leads/use-leads';
import { useSources } from '@/lib/sources/use-sources';
import { cn } from '@/lib/utils';

const STATUSES: LeadStatus[] = ['NEW', 'PROCESSING', 'NEEDS_REVIEW', 'SCORED', 'ROUTED', 'FAILED'];
const SEARCH_DELAY_MS = 300;

/**
 * The Leads list: priority tabs first ("who do I call?"), then search and the finer filters, then
 * the rows, newest first. The priority lives in the URL (`?tier=HOT`), so the Overview can link
 * straight to "Contact now" and Back returns to the same view.
 */
export function LeadsView() {
  const t = useTranslations('leads');
  const me = useCurrentMe();
  const admin = canManage(me.role);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // Everything but the priority is local state; the priority is read from the URL every render.
  const [local, setFilters] = useState<LeadFilters>(NO_FILTERS);
  const filters: LeadFilters = { ...local, tier: parseTier(params.get('tier')) };

  function setTier(tier: LeadTier | '') {
    const next = new URLSearchParams(params.toString());
    if (tier) next.set('tier', tier);
    else next.delete('tier');
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }
  // The search box updates at once; the request waits until typing pauses.
  const [typed, setTyped] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setFilters((f) => ({ ...f, q: typed })), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  // Members cannot read the sources list, so the source filter is for Owner and Admin.
  const sources = useSources(admin);
  // Previous / Next over pages of 25, 50 or 100: the list never grows without end. The cursors of the
  // pages already seen are kept, so Previous is exact; a new filter or page size starts at page 1.
  const [size, setSize] = useState(25);
  const pageKey = `${JSON.stringify(filters)}|${size}`;
  const [pager, setPager] = useState<{ key: string; cursors: (string | undefined)[] }>({
    key: pageKey,
    cursors: [undefined],
  });
  const cursors = pager.key === pageKey ? pager.cursors : [undefined];
  const pageIndex = cursors.length - 1;
  const leads = useLeadsPage(filters, cursors[pageIndex], size);
  const nextCursor = leads.data?.nextCursor ?? null;
  // One clock for every row, passed explicitly: without it next-intl falls back to the
  // environment's time and logs ENVIRONMENT_FALLBACK (server and client could disagree).
  const now = useNow({ updateInterval: 60_000 });
  const items = leads.data?.items ?? [];
  const filtered = hasFilters(filters);

  function clear() {
    setTyped('');
    setFilters(NO_FILTERS);
    if (filters.tier) setTier('');
  }

  return (
    <div className="flex flex-col gap-4">
      <TierTabs value={filters.tier} onChange={setTier} />
      {/* Phones: search on its own line, filters two by two. Wider: one row. */}
      <div className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
        <div className="relative col-span-2 min-w-0 sm:min-w-[240px] sm:flex-1">
          <Label htmlFor="lead-search" className="sr-only">
            {t('search')}
          </Label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            id="lead-search"
            type="search"
            autoComplete="off"
            maxLength={100}
            placeholder={t('searchPlaceholder')}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            className="pl-9"
          />
        </div>
        <Filter label={t('status')}>
          <NativeSelect
            value={filters.status}
            onChange={(event) =>
              setFilters({ ...filters, status: event.target.value as LeadFilters['status'] })
            }
          >
            <option value="">{t('allStatuses')}</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`statusName.${status}`)}
              </option>
            ))}
          </NativeSelect>
        </Filter>
        {admin && sources.data && sources.data.length > 0 ? (
          <Filter label={t('source')}>
            <NativeSelect
              value={filters.sourceId}
              onChange={(event) => setFilters({ ...filters, sourceId: event.target.value })}
            >
              <option value="">{t('allSources')}</option>
              {sources.data.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.name}
                </option>
              ))}
            </NativeSelect>
          </Filter>
        ) : null}
        <Filter label={t('email')}>
          <NativeSelect
            value={filters.freeMail}
            onChange={(event) =>
              setFilters({ ...filters, freeMail: event.target.value as LeadFilters['freeMail'] })
            }
          >
            <option value="">{t('anyEmail')}</option>
            <option value="false">{t('companyEmail')}</option>
            <option value="true">{t('freeEmail')}</option>
          </NativeSelect>
        </Filter>
        {filtered ? (
          <Button variant="ghost" onClick={clear}>
            {t('clear')}
          </Button>
        ) : null}
      </div>

      {leads.isPending ? (
        <LeadsSkeleton />
      ) : leads.isError ? (
        <section className="rounded-xl border border-border bg-card">
          <ErrorState title={t('loadTitle')} body={t('loadBody')}>
            <Button variant="outline" onClick={() => void leads.refetch()}>
              {t('retry')}
            </Button>
          </ErrorState>
        </section>
      ) : items.length === 0 ? (
        <section className="rounded-xl border border-border bg-card">
          {filtered ? (
            <StateView
              icon={SearchX}
              title={t('noMatchTitle')}
              body={t('noMatchBody')}
              className="min-h-80"
            >
              <Button variant="outline" onClick={clear}>
                {t('clear')}
              </Button>
            </StateView>
          ) : (
            <StateView
              icon={Users}
              tone="accent"
              title={t('emptyTitle')}
              body={admin ? t('emptyAdminBody') : t('emptyBody')}
              className="min-h-80"
            >
              {admin ? (
                <Link href="/settings/sources" className={cn(buttonVariants())}>
                  <Plug aria-hidden />
                  {t('connect')}
                </Link>
              ) : null}
            </StateView>
          )}
        </section>
      ) : (
        <>
          {/* Phones get cards: a six-column table cannot fit and would hide the priority. */}
          <ul
            aria-label={t('title')}
            className="flex flex-col overflow-hidden rounded-xl border border-border bg-card md:hidden"
          >
            {items.map((lead) => (
              <LeadCard key={lead.id} lead={lead} now={now} />
            ))}
          </ul>
          <section
            aria-label={t('title')}
            className="hidden overflow-x-auto rounded-xl border border-border bg-card md:block"
          >
            <table className="w-full min-w-[860px] border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <Th first>{t('colLead')}</Th>
                  <Th>
                    <span className="inline-flex items-center gap-1.5">
                      {t('colRating')}
                      <InfoTip label={t('scoreTipLabel')} title={t('scoreTipTitle')}>
                        <p>{t('scoreTip')}</p>
                      </InfoTip>
                    </span>
                  </Th>
                  <Th>{t('colCompany')}</Th>
                  <Th>{t('colSource')}</Th>
                  <Th>{t('colStatus')}</Th>
                  <Th>{t('colAdded')}</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((lead) => (
                  <LeadRow key={lead.id} lead={lead} now={now} />
                ))}
              </tbody>
            </table>
          </section>
          <nav aria-label={t('pager.label')} className="flex flex-wrap items-center gap-3">
            <span className="text-[13px] text-muted-foreground" role="status">
              {t('pager.range', {
                from: pageIndex * size + 1,
                to: pageIndex * size + items.length,
              })}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={pageIndex === 0 || leads.isFetching}
              onClick={() => setPager({ key: pageKey, cursors: cursors.slice(0, -1) })}
            >
              <ChevronLeft aria-hidden />
              {t('pager.prev')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!nextCursor || leads.isFetching}
              onClick={() =>
                setPager({ key: pageKey, cursors: [...cursors, nextCursor ?? undefined] })
              }
            >
              {t('pager.next')}
              <ChevronRight aria-hidden />
            </Button>
            <label className="ml-auto flex items-center gap-2 text-[13px] text-muted-foreground">
              {t('pager.size')}
              <NativeSelect
                className="h-9 w-auto"
                value={size}
                onChange={(event) => setSize(Number(event.target.value))}
              >
                {[25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </NativeSelect>
            </label>
          </nav>
        </>
      )}
    </div>
  );
}

function Filter({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 sm:min-w-[150px]">
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function Th({ children, first }: { children: React.ReactNode; first?: boolean }) {
  return (
    <th
      scope="col"
      className={cn(
        'border-b border-border py-2 font-medium whitespace-nowrap',
        first ? 'px-[18px]' : 'px-3',
      )}
    >
      {children}
    </th>
  );
}

function LeadRow({ lead, now }: { lead: LeadListItem; now: Date }) {
  const t = useTranslations('leads');
  const format = useFormatter();
  const added = new Date(lead.createdAt);
  return (
    <tr className="h-14 border-b border-border last:border-b-0 hover:bg-hover">
      <td className="max-w-[260px] px-[18px]">
        <Link
          href={`/leads/${lead.id}`}
          className="block truncate font-medium hover:underline focus-visible:underline"
          title={lead.name ?? undefined}
        >
          {lead.name ?? <span className="text-muted-foreground">{t('unnamed')}</span>}
          <span className="sr-only"> {lead.email ?? lead.phone}</span>
        </Link>
        <div
          className="truncate text-muted-foreground"
          title={lead.email ?? lead.phone ?? undefined}
        >
          {lead.email ?? lead.phone}
        </div>
      </td>
      <td className="px-3 whitespace-nowrap">
        {lead.tier ? (
          <span className="flex items-center gap-2">
            <TierBadge tier={lead.tier} />
            {lead.score === null ? null : (
              <span className="text-muted-foreground tabular-nums" title={t('scoreTitle')}>
                {t('scoreValue', { score: lead.score })}
              </span>
            )}
          </span>
        ) : (
          <span className="text-muted-foreground">{'–'}</span>
        )}
      </td>
      <td className="max-w-[220px] px-3">
        <div className="flex items-center gap-2">
          <span className="truncate" title={lead.company ?? undefined}>
            {lead.company ?? '–'}
          </span>
          {lead.isFreeMail ? (
            <Badge variant="outline" className="shrink-0">
              {t('freeBadge')}
            </Badge>
          ) : null}
          {lead.submissions > 1 ? (
            <Badge variant="secondary" className="shrink-0">
              {t('submitted', { count: lead.submissions })}
            </Badge>
          ) : null}
          {lead.possibleDuplicateOf ? (
            <Badge
              variant="outline"
              className="shrink-0 border-warm text-warm"
              title={t('possibleDuplicateOf', {
                who:
                  lead.possibleDuplicateOf.name ??
                  lead.possibleDuplicateOf.email ??
                  t('unknownLead'),
              })}
            >
              {t('possibleDuplicate')}
            </Badge>
          ) : null}
        </div>
      </td>
      <td className="max-w-[180px] px-3">
        <span className="flex items-center gap-1.5" title={lead.source.name}>
          <Plug className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">{lead.source.name}</span>
        </span>
      </td>
      <td className="px-3 whitespace-nowrap">{t(`statusName.${lead.status}`)}</td>
      <td className="px-3 whitespace-nowrap text-muted-foreground">
        <time dateTime={lead.createdAt} title={added.toLocaleString()}>
          {format.relativeTime(added, now)}
        </time>
      </td>
    </tr>
  );
}

/** One lead on a phone: who, how urgent, and where from, in a tappable card. */
function LeadCard({ lead, now }: { lead: LeadListItem; now: Date }) {
  const t = useTranslations('leads');
  const format = useFormatter();
  const added = new Date(lead.createdAt);
  const details = [lead.company, lead.source.name].filter(Boolean).join(' · ');
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        href={`/leads/${lead.id}`}
        className="flex flex-col gap-1.5 px-4 py-3.5 active:bg-hover"
      >
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-medium">
              {lead.name ?? <span className="text-muted-foreground">{t('unnamed')}</span>}
            </span>
            <span className="block truncate text-[13px] text-muted-foreground">
              {lead.email ?? lead.phone}
            </span>
          </span>
          {lead.tier ? <TierBadge tier={lead.tier} /> : null}
        </span>
        <span className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span className="truncate">{details}</span>
          <span className="shrink-0 tabular-nums">
            {lead.score === null ? null : `${t('scoreValue', { score: lead.score })} · `}
            <time dateTime={lead.createdAt}>{format.relativeTime(added, now)}</time>
          </span>
        </span>
      </Link>
    </li>
  );
}

function LeadsSkeleton() {
  return (
    <section className="rounded-xl border border-border bg-card" aria-hidden>
      {[0, 1, 2, 3, 4].map((n) => (
        <div
          key={n}
          className="flex h-14 items-center gap-4 border-b border-border px-[18px] last:border-b-0"
        >
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-24" />
        </div>
      ))}
    </section>
  );
}
