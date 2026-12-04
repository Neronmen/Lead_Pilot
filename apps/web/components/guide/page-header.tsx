import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * The top of every app page: the title, one sentence on what the page is for (in the words of the
 * person using it, not ours), and an optional help bubble and actions. Rendered on the server, so
 * the heading follows the language chosen at sign-in at once.
 *
 *   <PageHeader title={t('title')} description={t('sub')} help={<InfoTip ...>...</InfoTip>} />
 */
export function PageHeader({
  title,
  description,
  help,
  actions,
  className,
}: {
  title: string;
  description?: string;
  /** Usually an <InfoTip> that explains the page's words. */
  help?: ReactNode;
  /** Buttons or links on the right; they wrap under the title on narrow screens. */
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-3', className)}>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {help}
        </div>
        {description ? (
          <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
