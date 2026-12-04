import type { Metadata } from 'next';
import { Geist, JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { headers } from 'next/headers';
import { ThemeProvider } from 'next-themes';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Providers } from './providers';
import './globals.css';

// "Control tower" type: Geist for reading, Space Grotesk for headings and big numbers, JetBrains
// Mono for data read-outs (scores, times, ids). All three ship a Vietnamese subset.
const geist = Geist({ subsets: ['latin', 'vietnamese'], variable: '--font-geist-sans' });
const display = Space_Grotesk({ subsets: ['latin', 'vietnamese'], variable: '--font-display' });
const mono = JetBrains_Mono({ subsets: ['latin', 'vietnamese'], variable: '--font-data' });

// Runs in <head>, before the body is parsed and before anything is painted: a
// person who chose light gets light from the first frame. next-themes has its
// own script (in the body) for everything else; this one only covers the
// moment before it. Keep the storage key in sync with ThemeProvider below.
const EARLY_THEME_SCRIPT = `try{if(localStorage.getItem('lp-theme')==='light'){var h=document.documentElement;h.classList.remove('dark');h.style.colorScheme='light'}}catch(e){}`;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta');
  return { title: 'LeadPilot', description: t('description') };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  // The Content Security Policy's nonce for this request (proxy.ts): inline scripts without it
  // are refused by the browser.
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    // `dark` is on the server-rendered <html> (dark is the default theme), and
    // next-themes' inline script swaps it before the first paint when the
    // person chose light: no flash either way.
    <html
      lang={locale}
      className={cn('dark font-sans', geist.variable, display.variable, mono.variable)}
      suppressHydrationWarning
    >
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: EARLY_THEME_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>
        <NextIntlClientProvider>
          <ThemeProvider
            attribute="class"
            defaultTheme="dark"
            enableSystem={false}
            storageKey="lp-theme"
            disableTransitionOnChange
            nonce={nonce}
          >
            <Providers>{children}</Providers>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
