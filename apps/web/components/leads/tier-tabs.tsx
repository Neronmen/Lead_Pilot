'use client';

import type { LeadTier } from '@leadpilot/shared';
import { useTranslations } from 'next-intl';
import { TIER_LOOK, TIER_ORDER } from '@/lib/leads/tiers';
import { cn } from '@/lib/utils';

/**
 * One-tap filters for the priority ("All", "Contact now", "Follow up", ...): the first thing a person
 * wants on the leads list is "who do I call?", so it is a row of buttons, not a hidden select. Each
 * button says whether it is on (`aria-pressed`); on a narrow screen the row scrolls sideways.
 */
export function TierTabs({
  value,
  onChange,
  className,
}: {
  value: LeadTier | '';
  onChange: (tier: LeadTier | '') => void;
  className?: string;
}) {
  const t = useTranslations('tiers');
  const options: Array<LeadTier | ''> = ['', ...TIER_ORDER];
  return (
    <div
      role="group"
      aria-label={t('filterLabel')}
      className={cn('-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1', className)}
    >
      {options.map((tier) => {
        const active = value === tier;
        const Icon = tier ? TIER_LOOK[tier].icon : null;
        return (
          <button
            key={tier || 'all'}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tier)}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              active
                ? tier
                  ? TIER_LOOK[tier].badge
                  : 'border-foreground/30 bg-raised text-foreground'
                : 'border-border text-muted-foreground hover:bg-hover hover:text-foreground',
            )}
          >
            {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
            {tier ? t(tier) : t('all')}
          </button>
        );
      })}
    </div>
  );
}
