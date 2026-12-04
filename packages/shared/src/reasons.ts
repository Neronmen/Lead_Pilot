/**
 * The plain-language reasons the rules scorer gives for a rating ("Uses a company email address."),
 * in both languages, in ONE place.
 *
 * The server writes a reason in the workspace's language and stores it as text. A person who reads
 * the app in the other language (a demo visitor, someone who switched language) still needs to
 * understand it, so the web app calls `translateReason` before showing it. A reason it does not
 * know (the AI writes its own, in the workspace's language) comes back unchanged.
 *
 * To add a reason: add an entry here, use `reasonText` where it is made, and the tests check that
 * both languages round-trip.
 */

export type ReasonLanguage = 'en' | 'vi';

/** `{0}` is where the one value goes (a company, a country, an industry). */
interface ReasonTemplate {
  en: string;
  vi: string;
}

export const REASONS = {
  spam: {
    en: 'The contact details look made up or like spam.',
    vi: 'Thông tin liên hệ có vẻ bịa đặt hoặc là thư rác.',
  },
  freeEmail: {
    en: 'Uses a free email address, not a company one.',
    vi: 'Dùng email miễn phí, không phải email công ty.',
  },
  companyEmail: {
    en: 'Uses a company email address.',
    vi: 'Dùng email của công ty.',
  },
  namesCompany: {
    en: 'Names a company ({0}).',
    vi: 'Có nêu công ty ({0}).',
  },
  countryTarget: {
    en: 'Based in {0}, a country you target.',
    vi: 'Ở {0}, một quốc gia bạn nhắm tới.',
  },
  countryOutside: {
    en: 'Based in {0}, outside the countries you target.',
    vi: 'Ở {0}, ngoài các quốc gia bạn nhắm tới.',
  },
  industry: {
    en: 'Looks like it works in {0}.',
    vi: 'Có vẻ làm trong ngành {0}.',
  },
  buyingSignal: {
    en: 'Shows a buying signal: {0}.',
    vi: 'Có dấu hiệu muốn mua: {0}.',
  },
  asksPrice: {
    en: 'Asks about price, a demo or a start date.',
    vi: 'Hỏi giá, xin demo hoặc nêu ngày bắt đầu.',
  },
  onlyLooking: {
    en: 'Only looking for now: no budget, no date.',
    vi: 'Mới tìm hiểu: chưa có ngân sách, chưa có thời hạn.',
  },
  dealBreaker: {
    en: 'Matches a deal-breaker: {0}.',
    vi: 'Rơi vào điều loại trừ: {0}.',
  },
  notEnoughInfo: {
    en: 'Not enough information to tell.',
    vi: 'Chưa đủ thông tin để đánh giá.',
  },
} as const satisfies Record<string, ReasonTemplate>;

export type ReasonId = keyof typeof REASONS;

/** A reason in the given language. `value` fills `{0}` where the template has it. */
export function reasonText(id: ReasonId, language: ReasonLanguage, value?: string): string {
  const template = REASONS[id][language];
  return value === undefined ? template : template.replace('{0}', value);
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface Matcher {
  id: ReasonId;
  language: ReasonLanguage;
  pattern: RegExp;
}

/** One anchored pattern per template and language, built from the templates themselves. */
const MATCHERS: Matcher[] = (Object.keys(REASONS) as ReasonId[]).flatMap((id) =>
  (['en', 'vi'] as const).map((language) => {
    const source = escape(REASONS[id][language]).replace(escape('{0}'), '(.+)');
    return { id, language, pattern: new RegExp(`^${source}$`, 's') };
  }),
);

/**
 * The same reason in `to`. Text that is not one of the known reasons (for example the AI's own
 * wording) is returned as it is, so this is always safe to call.
 */
export function translateReason(text: string, to: ReasonLanguage): string {
  const trimmed = text.trim();
  for (const { id, language, pattern } of MATCHERS) {
    const match = pattern.exec(trimmed);
    if (!match) continue;
    return language === to ? text : reasonText(id, to, match[1]);
  }
  return text;
}
