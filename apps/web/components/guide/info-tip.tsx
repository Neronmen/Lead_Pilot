'use client';

import { CircleHelp } from 'lucide-react';
import type { ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

/**
 * A small "?" next to a word people may not know (a priority, the fit score, a status). It opens on
 * click or Enter, not hover, so it works by touch and keyboard; Escape or a click outside closes it.
 *
 *   <InfoTip label={t('scoreHelpLabel')} title={t('scoreHelpTitle')}>{t('scoreHelp')}</InfoTip>
 */
export function InfoTip({
  label,
  title,
  children,
  className,
}: {
  /** What the button says to a screen reader, e.g. "What is the fit score?". */
  label: string;
  /** Optional bold first line inside the bubble. */
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={label}
        className={cn(
          // 20 px icon, 32 px target (the ::before widens it without moving the layout).
          'relative inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors before:absolute before:-inset-1.5 before:content-[""] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=open]:text-accent-text',
          className,
        )}
      >
        <CircleHelp className="size-4" aria-hidden />
      </PopoverTrigger>
      <PopoverContent>
        {title ? <p className="mb-1.5 font-semibold">{title}</p> : null}
        <div className="flex flex-col gap-2 leading-relaxed text-muted-foreground">{children}</div>
      </PopoverContent>
    </Popover>
  );
}
