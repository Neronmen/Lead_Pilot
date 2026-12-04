'use client';

import type { LeadTier } from '@leadpilot/shared';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { TierBadge } from '@/components/leads/tier-badge';
import { leadsHref, TIER_ORDER } from '@/lib/leads/tiers';
import { cn } from '@/lib/utils';

/**
 * The four priorities with what each means and what to do. Used inside help bubbles and on the
 * Overview. With `counts`, each row shows how many leads have it; with `linked`, each row opens the
 * leads list filtered to it.
 *
 *   <TierGuide />                                  // the legend alone
 *   <TierGuide counts={data.byTier} linked />      // a to-do list for the Overview
 */
export function TierGuide({
  counts,
  linked = false,
  className,
}: {
  counts?: Partial<Record<LeadTier, number>>;
  linked?: boolean;
  className?: string;
}) {
  const t = useTranslations('tiers');
  return (
    <ul className={cn('flex flex-col gap-1', className)}>
      {TIER_ORDER.map((tier) => {
        const count = counts?.[tier];
        const body = (
          <>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex items-center gap-2">
                <TierBadge tier={tier} />
                {count === undefined ? null : (
                  <span className="text-[13px] font-medium tabular-nums">
                    {t('count', { count })}
                  </span>
                )}
              </span>
              <span className="text-[13px] leading-snug text-muted-foreground">
                {t(`meaning.${tier}`)}
              </span>
            </span>
            {linked ? (
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            ) : null}
          </>
        );
        return (
          <li key={tier}>
            {linked ? (
              <Link
                href={leadsHref(tier)}
                className="-mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {body}
              </Link>
            ) : (
              <div className="flex items-center gap-3 py-1.5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
