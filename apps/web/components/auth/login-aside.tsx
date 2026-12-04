import { Globe, Sparkles, Webhook, Workflow, Zap, type LucideIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { TIER_LOOK, TIER_ORDER } from '@/lib/leads/tiers';
import { cn } from '@/lib/utils';

const SOURCES: { id: 'web' | 'zapier' | 'make' | 'n8n'; icon: LucideIcon }[] = [
  { id: 'web', icon: Globe },
  { id: 'zapier', icon: Zap },
  { id: 'make', icon: Workflow },
  { id: 'n8n', icon: Webhook },
];

/** One row per source and per priority, so every line meets the middle at the row's own height. */
const ROW_Y = [12.5, 37.5, 62.5, 87.5];
const TIER_STROKE = ['var(--primary)', 'var(--warm)', 'var(--cold)', 'var(--junk)'];

/**
 * Login's right column: how LeadPilot works in one picture. Leads arrive from your sources (left),
 * the AI rates each one (middle), and each lands in a priority with what to do about it (right),
 * then a sample lead. Lines carry a slow flow; reduced motion leaves them still. Decorative: the
 * pitch under it says the same in words.
 */
export async function LoginAside() {
  const t = await getTranslations('auth.aside');
  const tiers = await getTranslations('tiers');
  const names = { HOT: t('hot'), WARM: t('warm'), COLD: t('cold'), JUNK: tiers('JUNK') };
  return (
    <>
      <div
        aria-hidden
        className="relative h-[440px] overflow-hidden rounded-2xl border border-border bg-background"
      >
        <svg
          className="absolute inset-x-0 inset-y-4 h-[calc(100%-2rem)] w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          fill="none"
        >
          {ROW_Y.map((y, i) => (
            <path
              key={`in-${i}`}
              className="flow-line"
              d={`M30 ${y} C40 ${y} 38 50 50 50`}
              stroke="var(--border-strong)"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
              style={{ animationDelay: `${i * 0.35}s` }}
            />
          ))}
          {ROW_Y.map((y, i) => (
            <path
              key={`out-${i}`}
              className="flow-line"
              d={`M50 50 C60 50 58 ${y} 66 ${y}`}
              stroke={TIER_STROKE[i]}
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
              style={{ animationDelay: `${i * 0.35}s` }}
            />
          ))}
        </svg>

        <span className="absolute top-3 left-4 font-mono text-[11px] tracking-[0.14em] text-muted-foreground">
          {t('sources')}
        </span>
        <div className="absolute inset-y-4 left-[4%] flex w-[26%] min-w-0 flex-col">
          {SOURCES.map(({ id, icon: Icon }) => (
            <div key={id} className="flex flex-1 items-center">
              <span className="flex w-full min-w-0 items-center gap-2 rounded-lg border border-border bg-card px-2 py-1.5 text-[12px] text-foreground">
                <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{t(`chips.${id}`)}</span>
              </span>
            </div>
          ))}
        </div>

        <div className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2">
          <span className="flex size-12 items-center justify-center rounded-full border border-accent-line bg-accent-soft text-accent-text shadow-[0_0_28px_var(--primary)]">
            <Sparkles className="size-5" />
          </span>
          <span className="rounded-md border border-accent-line bg-background px-2 py-[3px] font-mono text-[11px] tracking-[0.14em] whitespace-nowrap text-accent-text">
            {t('gate')}
          </span>
        </div>

        <div className="absolute inset-y-4 right-[3%] flex w-[29%] min-w-0 flex-col">
          {TIER_ORDER.map((tier) => {
            const look = TIER_LOOK[tier];
            return (
              <div key={tier} className="flex flex-1 items-center">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span
                    className={cn(
                      'inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold',
                      look.badge,
                    )}
                  >
                    <look.icon className="size-3 shrink-0" />
                    {names[tier]}
                  </span>
                  <span className="line-clamp-3 text-[11px] leading-snug text-muted-foreground">
                    {tiers(`meaning.${tier}`)}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="font-mono text-[11px] tracking-[0.14em] text-accent-text">
          {t('eyebrow')}
        </span>
        <p className="text-2xl leading-[31px] font-semibold tracking-tight">{t('pitch')}</p>
      </div>

      <div
        aria-hidden
        className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-raised p-[18px]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[15px] font-semibold">{t('sample.name')}</span>
            <span className="text-[13px] text-muted-foreground">{t('sample.role')}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[26px] font-medium tabular-nums">
              {t('sample.score')}
            </span>
            <span className="rounded-full border border-accent-line bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent-text">
              {t('hot')}
            </span>
          </div>
        </div>
        <dl className="flex flex-col gap-2 text-[13px]">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t('sample.assigned')}</dt>
            <dd className="font-medium">{t('sample.assignedValue')}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t('sample.actions')}</dt>
            <dd>{t('sample.actionsValue')}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t('sample.scored')}</dt>
            <dd className="font-mono text-xs">{t('sample.scoredValue')}</dd>
          </div>
        </dl>
      </div>
    </>
  );
}
