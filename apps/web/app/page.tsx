import { Bell, Filter, Inbox } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { RadarScope } from '@/components/landing/radar-scope';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { ThemeToggle } from '@/components/theme-toggle';
import { buttonVariants } from '@/components/ui/button';
import { DEMO_LOGIN } from '@/lib/demo';
import { cn } from '@/lib/utils';

/**
 * The public front page: what LeadPilot does in a few plain sentences, a radar of leads arriving,
 * a sample of one rated lead and the two ways in. Static and light on purpose: the radar is SVG and
 * CSS, and the only scripts are the theme and language buttons.
 */
export default async function HomePage() {
  const t = await getTranslations('landing');
  const steps = [
    { icon: Inbox, title: t('how.arrive.title'), body: t('how.arrive.body') },
    { icon: Filter, title: t('how.rate.title'), body: t('how.rate.body') },
    { icon: Bell, title: t('how.handover.title'), body: t('how.handover.body') },
  ];
  const reasons = [t('sample.r1'), t('sample.r2'), t('sample.r3')];
  const trust = [t('trust.t1'), t('trust.t2'), t('trust.t3'), t('trust.t4')];

  return (
    <div className="min-h-screen bg-background bg-grid text-foreground">
      <header className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-4 sm:gap-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Logo />
          {t('brand')}
        </Link>
        <span className="flex-1" />
        <LocaleSwitcher />
        <ThemeToggle />
        <Link href="/login" className={cn(buttonVariants({ variant: 'outline' }), 'shrink-0')}>
          {t('signIn')}
        </Link>
      </header>

      <main id="main" className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-4 pt-10 pb-20">
        <section className="grid items-center gap-10 md:grid-cols-[1.15fr_1fr]">
          <div className="flex flex-col gap-6">
            <span className="label-caps inline-flex w-fit items-center gap-2 rounded-full border border-accent-line bg-accent-soft px-3 py-1 text-accent-text">
              <span className="live-dot size-1.5 rounded-full bg-signal" aria-hidden />
              {t('hero.kicker')}
            </span>
            <h1 className="max-w-3xl text-4xl leading-[1.05] font-semibold sm:text-[56px]">
              {t('hero.title')}
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground">{t('hero.sub')}</p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href="/signup"
                className={cn(buttonVariants({ size: 'lg' }), 'shadow-[var(--glow)]')}
              >
                {t('hero.create')}
              </Link>
              <Link href="/login" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
                {DEMO_LOGIN ? t('hero.demo') : t('signIn')}
              </Link>
            </div>
          </div>
          <RadarScope />
        </section>

        <section aria-labelledby="how" className="flex flex-col gap-5">
          <h2 id="how" className="text-2xl font-semibold tracking-tight">
            {t('how.title')}
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, body }, index) => (
              <li
                key={title}
                className="relative flex flex-col gap-2 overflow-hidden rounded-xl border border-border bg-card px-[18px] py-4 transition-colors hover:border-accent-line"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex size-10 items-center justify-center rounded-lg border border-accent-line bg-accent-soft text-accent-text">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="label-caps text-muted-foreground" aria-hidden>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </div>
                <h3 className="text-[15px] leading-[22px] font-semibold">{title}</h3>
                <p className="text-sm text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="sample"
          className="grid items-start gap-6 md:grid-cols-[1fr_1.1fr]"
        >
          <div className="flex flex-col gap-3">
            <h2 id="sample" className="text-2xl font-semibold tracking-tight">
              {t('sample.title')}
            </h2>
            <p className="text-muted-foreground">{t('sample.body')}</p>
          </div>
          <article
            aria-label={t('sample.cardLabel')}
            className="flex flex-col gap-3 rounded-xl border border-border border-l-4 border-l-primary bg-card px-[18px] py-4 shadow-[var(--shadow)]"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-heading text-lg font-semibold">{t('sample.name')}</span>
              <span className="label-caps rounded-full border border-accent-line bg-accent-soft px-2 py-0.5 text-accent-text">
                {t('sample.tier')}
              </span>
              <span className="ml-auto font-mono text-sm tabular-nums text-accent-text">
                {t('sample.score')}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">{t('sample.company')}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              {reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            <p className="text-[13px] text-muted-foreground">{t('sample.sentTo')}</p>
          </article>
        </section>

        <section aria-labelledby="trust" className="flex flex-col gap-4">
          <h2 id="trust" className="text-2xl font-semibold tracking-tight">
            {t('trust.title')}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {trust.map((item) => (
              <li
                key={item}
                className="rounded-xl border border-border bg-card px-[18px] py-3 text-sm"
              >
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col items-start gap-3 rounded-2xl border border-accent-line bg-[radial-gradient(circle_at_top_right,var(--accent-soft),transparent_60%)] bg-card px-6 py-8">
          <h2 className="text-2xl font-semibold tracking-tight">{t('cta.title')}</h2>
          <p className="text-muted-foreground">{t('cta.body')}</p>
          <Link href="/signup" className={cn(buttonVariants({ size: 'lg' }))}>
            {t('hero.create')}
          </Link>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-wrap gap-x-4 gap-y-1 px-4 pb-10 text-xs text-muted-foreground">
        <span>{t('footer')}</span>
        <Link href="/privacy" className="underline underline-offset-2">
          {t('legalPrivacy')}
        </Link>
        <Link href="/terms" className="underline underline-offset-2">
          {t('legalTerms')}
        </Link>
      </footer>
    </div>
  );
}
