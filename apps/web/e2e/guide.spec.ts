import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser } from '@playwright/test';
import en from '../messages/en.json';
import vi from '../messages/vi.json';
import { APP, MockApi, prepare, type Lang } from './mock-api';

async function open(browser: Browser, lang: Lang = 'en') {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await prepare(context, 'dark', lang);
  const api = new MockApi({ role: 'OWNER' });
  await api.install(context);
  const page = await context.newPage();
  return { context, api, page };
}

const q = en.guide.quickStart;

test.describe('Start here (Overview)', () => {
  test('explains the three steps, links to who to contact, and can be hidden and brought back', async ({
    browser,
  }) => {
    const { context, page } = await open(browser);
    await page.goto(`${APP}/overview`);
    await expect(page.getByRole('heading', { name: q.title })).toBeVisible();
    // The main button says how many leads wait, and opens exactly that list.
    await expect(page.getByRole('link', { name: /See the 41 to contact now/ })).toHaveAttribute(
      'href',
      '/leads?tier=HOT',
    );

    await page.getByRole('button', { name: q.gotIt }).click();
    await expect(page.getByRole('heading', { name: q.title })).toHaveCount(0);
    // It stays hidden after a reload, and the header offers a way back.
    await page.reload();
    await expect(page.getByRole('button', { name: q.show })).toBeVisible();
    await expect(page.getByRole('heading', { name: q.title })).toHaveCount(0);

    await page.getByRole('button', { name: q.show }).click();
    await expect(page.getByRole('heading', { name: q.title })).toBeVisible();
    await expect(page.getByRole('button', { name: q.show })).toHaveCount(0);
    await context.close();
  });

  test('the priority list says what each level means and links to its leads', async ({
    browser,
  }) => {
    const { context, page } = await open(browser);
    await page.goto(`${APP}/overview`);
    const list = page.getByRole('region', { name: en.overview.tiers });
    for (const tier of ['HOT', 'WARM', 'COLD', 'JUNK'] as const) {
      await expect(list.getByText(en.tiers.meaning[tier])).toBeVisible();
      await expect(list.getByRole('link', { name: new RegExp(en.tiers[tier]) })).toHaveAttribute(
        'href',
        `/leads?tier=${tier}`,
      );
    }
    await context.close();
  });

  test('is in Vietnamese too, with nothing left in English', async ({ browser }) => {
    const { context, page } = await open(browser, 'vi');
    await page.goto(`${APP}/overview`);
    await expect(page.getByRole('heading', { name: vi.guide.quickStart.title })).toBeVisible();
    await expect(page.getByText(en.guide.quickStart.title)).toHaveCount(0);
    await context.close();
  });
});

test.describe('Leads: priority tabs and the "?" help', () => {
  test('a tab filters the list and the address, and the address opens the same view', async ({
    browser,
  }) => {
    const { context, page } = await open(browser);
    await page.goto(`${APP}/leads`);
    const tabs = page.getByRole('group', { name: en.tiers.filterLabel });
    await expect(tabs.getByRole('button', { name: en.tiers.all })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await tabs.getByRole('button', { name: en.tiers.HOT }).click();
    await expect(page).toHaveURL(/\/leads\?tier=HOT$/);
    await expect(tabs.getByRole('button', { name: en.tiers.HOT })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const rows = page.getByRole('row').filter({ hasText: en.tiers.HOT });
    await expect(rows.first()).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: en.tiers.JUNK })).toHaveCount(0);

    // Opening the address directly gives the same view; "All" clears it.
    await page.goto(`${APP}/leads?tier=HOT`);
    await expect(tabs.getByRole('button', { name: en.tiers.HOT })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await tabs.getByRole('button', { name: en.tiers.all }).click();
    await expect(page).toHaveURL(/\/leads$/);
    // A made-up priority in the address is ignored, not an error.
    await page.goto(`${APP}/leads?tier=BANANA`);
    await expect(tabs.getByRole('button', { name: en.tiers.all })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await context.close();
  });

  test('the "?" opens on click, explains the four priorities, and Escape closes it', async ({
    browser,
  }) => {
    const { context, page } = await open(browser);
    await page.goto(`${APP}/leads`);
    const help = page.getByRole('button', { name: en.leads.helpLabel });
    await help.click();
    const bubble = page.getByRole('dialog');
    await expect(bubble.getByText(en.leads.helpTitle)).toBeVisible();
    for (const tier of ['HOT', 'WARM', 'COLD', 'JUNK'] as const) {
      await expect(bubble.getByText(en.tiers.meaning[tier])).toBeVisible();
    }
    // The bubble must not break accessibility while it is open.
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(bubble).toHaveCount(0);
    await expect(help).toBeFocused();
    await context.close();
  });

  test('works on a phone: the tabs scroll sideways and nothing overflows the page', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 800 } });
    await prepare(context, 'dark', 'en');
    await new MockApi({ role: 'OWNER' }).install(context);
    const page = await context.newPage();
    await page.goto(`${APP}/leads`);
    await expect(page.getByRole('button', { name: en.tiers.HOT })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await context.close();
  });
});

test.describe('Phones', () => {
  test('Overview and Leads fit the screen; leads show as tappable cards', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 800 } });
    await prepare(context, 'dark', 'vi');
    await new MockApi({ role: 'OWNER' }).install(context);
    const page = await context.newPage();
    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    await page.goto(`${APP}/overview`);
    await expect(page.getByRole('heading', { name: vi.guide.quickStart.title })).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);

    await page.goto(`${APP}/leads`);
    const cards = page.getByRole('list', { name: vi.leads.title });
    await expect(cards.getByRole('link', { name: /Ann Lee/ })).toBeVisible();
    await expect(page.getByRole('table')).toBeHidden();
    expect(await overflow()).toBeLessThanOrEqual(0);
    await context.close();
  });

  test('the logo on the sign-in page goes back to the home page', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 800 } });
    await prepare(context, 'dark', 'en');
    await new MockApi({ refresh: 'expired', role: 'OWNER' }).install(context);
    const page = await context.newPage();
    await page.goto(`${APP}/login`);
    await page.getByRole('link', { name: en.auth.home }).click();
    await expect(page).toHaveURL(`${APP}/`);
    await context.close();
  });
});
