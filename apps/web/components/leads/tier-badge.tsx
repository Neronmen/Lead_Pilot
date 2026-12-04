'use client';

import type { LeadTier } from '@leadpilot/shared';
import { useTranslations } from 'next-intl';
import { TIER_LOOK } from '@/lib/leads/tiers';
import { cn } from '@/lib/utils';

/**
 * The priority as a pill: an icon, the name ("Contact now") and, on hover, what it means. The text is
 * always there: colour is never the only signal.
 */
export function TierBadge({
  tier,
  size = 'sm',
  className,
}: {
  tier: LeadTier;
  /** `md` for headers such as the lead page. */
  size?: 'sm' | 'md';
  className?: string;
}) {
  const t = useTranslations('tiers');
  const { icon: Icon, badge } = TIER_LOOK[tier];
  return (
    <span
      title={t(`meaning.${tier}`)}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border font-medium whitespace-nowrap',
        size === 'sm' ? 'h-5 px-2 text-xs' : 'h-7 px-2.5 text-[13px]',
        badge,
        className,
      )}
    >
      <Icon className={size === 'sm' ? 'size-3' : 'size-3.5'} aria-hidden />
      {t(tier)}
    </span>
  );
}
