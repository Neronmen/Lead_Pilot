import type { LeadTier } from '@leadpilot/shared';
import { Ban, Clock, MoveDown, PhoneCall, type LucideIcon } from 'lucide-react';

/**
 * The four priorities, in the order a person should work through them. The API still calls them
 * HOT, WARM, COLD and JUNK; people see what to do instead ("Contact now", "Follow up", ...), from
 * `tiers.<TIER>` in the message files, with the meaning in `tiers.meaning.<TIER>`.
 */
export const TIER_ORDER: readonly LeadTier[] = ['HOT', 'WARM', 'COLD', 'JUNK'];

interface TierLook {
  icon: LucideIcon;
  /** Pill: background, text and border. */
  badge: string;
  /** A solid fill for bars and chart segments. */
  fill: string;
}

/** Colour is never the only signal: every priority also has its own icon and its name. */
export const TIER_LOOK: Record<LeadTier, TierLook> = {
  HOT: {
    icon: PhoneCall,
    badge: 'bg-accent-soft text-accent-text border-accent-line',
    fill: 'bg-primary',
  },
  WARM: { icon: Clock, badge: 'bg-warm-bg text-warm border-warm/30', fill: 'bg-warm' },
  COLD: { icon: MoveDown, badge: 'bg-cold-bg text-cold border-cold/30', fill: 'bg-cold' },
  JUNK: { icon: Ban, badge: 'bg-junk-bg text-junk border-junk/30', fill: 'bg-junk' },
};

/** The leads list filtered to one priority (the list reads `?tier=` on load). */
export function leadsHref(tier?: LeadTier): string {
  return tier ? `/leads?tier=${tier}` : '/leads';
}

/** `?tier=` from a URL, only when it names a real priority. */
export function parseTier(value: string | null | undefined): LeadTier | '' {
  return TIER_ORDER.includes(value as LeadTier) ? (value as LeadTier) : '';
}
