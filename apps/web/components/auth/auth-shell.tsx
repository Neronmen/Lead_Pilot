import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { ThemeToggle } from '@/components/theme-toggle';
import { cn } from '@/lib/utils';

/**
 * The frame of the sign-in pages (Login, Sign up, Accept invite): brand and
 * language on top, the form in the middle, a short footer. With `aside`, the
 * page is two columns from 1024px (Login's right column); without, one
 * centred column on the grid background (Accept invite).
 */
export async function AuthShell({
  children,
  aside,
  asideClassName,
  className,
}: {
  children: ReactNode;
  aside?: ReactNode;
  asideClassName?: string;
  className?: string;
}) {
  const t = await getTranslations();
  return (
    <div className={cn('flex min-h-dvh flex-wrap bg-background text-foreground', className)}>
      <div className="relative isolate flex min-w-0 flex-1 basis-[480px] flex-col overflow-hidden bg-grid px-5 py-6 sm:px-10 sm:py-7">
        {/* A warm glow behind the form, so the page is not a flat black box. Decorative only. */}
        <div
          aria-hidden
          className="pointer-events-none absolute top-1/3 left-1/2 -z-10 size-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--primary)_20%,transparent),transparent_65%)]"
        />
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="-m-1.5 flex items-center gap-2.5 rounded-lg p-1.5 transition-opacity hover:opacity-80"
            aria-label={t('auth.home')}
          >
            <Logo size={28} />
            <span className="text-base font-semibold">{t('shell.brand')}</span>
          </Link>
          <div className="flex items-center gap-2">
            <LocaleSwitcher />
            <ThemeToggle className="size-[38px]" />
          </div>
        </header>
        <main className="mx-auto flex w-full flex-1 flex-col justify-center py-8 sm:py-10">
          {children}
        </main>
        <footer className="text-xs text-muted-foreground">
          {t('auth.footer', { year: new Date().getFullYear() })}
        </footer>
      </div>
      {aside ? (
        <aside
          className={cn(
            'hidden min-w-0 flex-1 basis-[480px] flex-col justify-center gap-6 border-l border-border bg-card px-11 py-12 lg:flex',
            asideClassName,
          )}
        >
          {aside}
        </aside>
      ) : null}
    </div>
  );
}
