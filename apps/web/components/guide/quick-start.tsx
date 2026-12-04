'use client';

import { ArrowRight, Compass, Inbox, ListChecks, PhoneCall, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';
import { useDismissible } from '@/lib/guide/use-dismissible';
import { leadsHref } from '@/lib/leads/tiers';
import { cn } from '@/lib/utils';

const GUIDE_KEY = 'quick-start';

const STEPS = [
  { id: 'arrive', icon: Inbox },
  { id: 'sort', icon: ListChecks },
  { id: 'contact', icon: PhoneCall },
] as const;

/**
 * "Start here": what LeadPilot does, in three steps a newcomer can follow, and the one thing to do
 * next. Shown until the person hides it; `QuickStartButton` brings it back.
 *
 * @param contactNow how many leads are waiting with "Contact now" (the main call to action).
 * @param toCheck how many leads wait for a person in "To check"; the second link shows only if > 0.
 */
export function QuickStart({ contactNow, toCheck }: { contactNow: number; toCheck: number }) {
  const t = useTranslations('guide.quickStart');
  const guide = useDismissible(GUIDE_KEY);
  // Not known yet (server, hydration) or hidden: render nothing, so it never flashes.
  if (guide.hidden !== false) return null;

  return (
    <section
      aria-labelledby="quick-start-title"
      className="relative flex flex-col gap-4 rounded-xl border border-accent-line bg-card px-[18px] py-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="quick-start-title" className="text-[15px] leading-[22px] font-semibold">
            {t('title')}
          </h2>
          <p className="text-[13px] text-muted-foreground">{t('sub')}</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="-mt-1 -mr-2 shrink-0"
          aria-label={t('hide')}
          onClick={guide.hide}
        >
          <X aria-hidden />
        </Button>
      </div>

      <ol className="grid gap-3 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step.id} className="flex gap-3 rounded-lg border border-border bg-raised/40 p-3">
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-accent-line bg-accent-soft text-accent-text"
              aria-hidden
            >
              <step.icon className="size-4" />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">
                <span className="text-muted-foreground" aria-hidden>
                  {`${index + 1}. `}
                </span>
                {t(`steps.${step.id}.title`)}
              </span>
              <span className="text-[13px] leading-snug text-muted-foreground">
                {t(`steps.${step.id}.body`)}
              </span>
            </span>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        {contactNow > 0 ? (
          <Link href={leadsHref('HOT')} className={cn(buttonVariants())}>
            <PhoneCall aria-hidden />
            {t('ctaContact', { count: contactNow })}
          </Link>
        ) : (
          <Link href={leadsHref()} className={cn(buttonVariants())}>
            {t('ctaLeads')}
            <ArrowRight aria-hidden />
          </Link>
        )}
        {toCheck > 0 ? (
          <Link href="/review" className={cn(buttonVariants({ variant: 'outline' }))}>
            {t('ctaCheck', { count: toCheck })}
          </Link>
        ) : null}
        <Button variant="ghost" onClick={guide.hide}>
          {t('gotIt')}
        </Button>
      </div>
    </section>
  );
}

/** "How it works": shown in the page header only while the guide above is hidden. */
export function QuickStartButton() {
  const t = useTranslations('guide.quickStart');
  const guide = useDismissible(GUIDE_KEY);
  if (guide.hidden !== true) return null;
  return (
    <Button variant="outline" size="sm" onClick={guide.show}>
      <Compass aria-hidden />
      {t('show')}
    </Button>
  );
}
