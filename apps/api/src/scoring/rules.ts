import type { IcpRubric, ScoreOutput } from '@leadpilot/shared';

/** What scoring looks at about one lead. All of it is data from the outside world. */
export interface ScoringInput {
  lead: {
    email: string | null;
    phone: string | null;
    firstName: string | null;
    lastName: string | null;
    company: string | null;
    domain: string | null;
    country: string | null;
    isFreeMail: boolean;
    /** What the person wrote and said about the deal (the best signals). */
    message: string | null;
    budget: string | null;
    timeline: string | null;
    jobTitle: string | null;
    interest: string | null;
    customFields: Record<string, unknown>;
  };
  rubric: IcpRubric;
  /** The language the reasons and the suggested reply are written in (the workspace's language). */
  language?: 'en' | 'vi';
  /** What enrichment read from the company's website (may be empty). */
  company: { title: string | null; description: string | null; text: string } | null;
}

export const tierOf = (score: number): ScoreOutput['tier'] =>
  score >= 75 ? 'hot' : score >= 50 ? 'warm' : score >= 25 ? 'cold' : 'junk';

const SPAM_LOCAL = /^(test|asdf|qwerty|xxx|aaa+|none|noreply|no-reply)\d*$/i;

/** Words of mass mail: prizes, crypto, link selling, instant loans. */
const SPAM_WORDS =
  /\b(bitcoin|crypto|backlinks?|casino|lottery|viagra|you have won|congratulations|click here|guaranteed (returns|results)|no credit check|page 1 of google|limited offer|bank details)\b|!!!/gi;

/** A person who is ready to buy: asks for a price, a quote or a demo, or has a budget or a near date. */
const STRONG_INTENT =
  /\b(pric(e|es|ing)|quote|demo|budget|approved|book a|buy|purchase|contract|cost|go live|start within|this (quarter|month|week)|next week|asap)\b|báo giá|lịch demo|triển khai/i;

/** A person who is only looking: no date, no need yet. */
const WEAK_INTENT =
  /\b(next year|may need|might|maybe|curious|learning how|send (me )?(information|info|a brochure)|brochure|just looking|for a report|thesis)\b|tài liệu|tìm hiểu/i;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "Agencies and resellers" -> agency, agencies, reseller, resellers ... matched as whole words. */
function phrasePattern(phrase: string): RegExp[] {
  return phrase
    .toLowerCase()
    .split(/,|\/|\band\b|\bor\b/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3)
    .map((part) => {
      const stem = part.replace(/ies$/, 'y').replace(/(?<=[^s])s$/, '');
      const plural = stem.endsWith('y') ? `${stem.slice(0, -1)}ies` : `${stem}s`;
      const forms = [stem, plural, `${stem}es`].map(escapeRegExp).join('|');
      return new RegExp(`\\b(${forms})\\b`, 'i');
    });
}

const matches = (phrase: string, text: string) =>
  text.includes(phrase.toLowerCase()) || phrasePattern(phrase).some((re) => re.test(text));

/** All the text we have about the lead, lower-cased, for phrase matching. */
function haystack(input: ScoringInput): string {
  const { lead, company } = input;
  return [
    lead.email,
    lead.message,
    lead.budget,
    lead.timeline,
    lead.jobTitle,
    lead.interest,
    lead.company,
    lead.domain,
    JSON.stringify(lead.customFields),
    company?.title,
    company?.description,
    company?.text,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

/**
 * A deterministic score from the ideal customer, with no AI. It is the fallback
 * when the AI is unavailable or its answer is unusable, and the engine of the
 * mock provider (so the demo and the tests are repeatable). `facts` is how much
 * we know about the lead: it sets the mock's confidence.
 */
export function ruleScore(input: ScoringInput): ScoreOutput & { facts: number } {
  const { lead, rubric } = input;
  const text = haystack(input);
  const reasons: string[] = [];
  // The reasons are read by people, in the workspace's language.
  const say = (en: string, vi: string) => (input.language === 'vi' ? vi : en);
  let score = 25;
  let facts = 0;

  const local = lead.email?.split('@')[0] ?? '';
  const names = `${lead.firstName ?? ''} ${lead.lastName ?? ''}`;
  const words = (`${lead.message ?? ''} ${names}`.match(SPAM_WORDS) ?? []).length;
  const isSpam =
    SPAM_LOCAL.test(local) ||
    /https?:|www\./i.test(names) ||
    words >= 2 ||
    (words === 1 && (lead.isFreeMail || !lead.company));
  if (isSpam) {
    return {
      score: 5,
      tier: 'junk',
      isSpam: true,
      confidence: 0.9,
      reasons: [
        say(
          'The contact details look made up or like spam.',
          'Thông tin liên hệ có vẻ bịa đặt hoặc là thư rác.',
        ),
      ],
      facts,
    };
  }

  if (lead.email) {
    if (lead.isFreeMail) {
      score -= 5;
      reasons.push(
        say(
          'Uses a free email address, not a company one.',
          'Dùng email miễn phí, không phải email công ty.',
        ),
      );
    } else {
      score += 10;
      facts += 1;
      reasons.push(say('Uses a company email address.', 'Dùng email của công ty.'));
    }
  }
  if (lead.company) {
    score += 5;
    facts += 1;
    reasons.push(say(`Names a company (${lead.company}).`, `Có nêu công ty (${lead.company}).`));
  }
  if (lead.phone) {
    score += 3;
    facts += 1;
  }
  if (lead.firstName || lead.lastName) facts += 1;
  for (const field of [lead.message, lead.budget, lead.timeline, lead.jobTitle])
    if (field) facts += 1;

  if (lead.country) {
    facts += 1;
    if (rubric.countries.length > 0) {
      if (rubric.countries.includes(lead.country)) {
        score += 10;
        reasons.push(
          say(
            `Based in ${lead.country}, a country you target.`,
            `Ở ${lead.country}, một quốc gia bạn nhắm tới.`,
          ),
        );
      } else {
        score -= 10;
        reasons.push(
          say(
            `Based in ${lead.country}, outside the countries you target.`,
            `Ở ${lead.country}, ngoài các quốc gia bạn nhắm tới.`,
          ),
        );
      }
    }
  }

  const industry = rubric.industries.find((name) => matches(name, text));
  if (industry) {
    score += 20;
    reasons.push(say(`Looks like it works in ${industry}.`, `Có vẻ làm trong ngành ${industry}.`));
  }
  if (input.company && input.company.text) facts += 1;

  // What the person said about buying. Only their own words count (not the company website).
  const said = [lead.message, lead.budget, lead.timeline, lead.interest].filter(Boolean).join(' ');
  const signal = rubric.budgetSignals.find((name) => matches(name, said.toLowerCase()));
  if (signal || STRONG_INTENT.test(said)) {
    score += 20;
    reasons.push(
      signal
        ? say(`Shows a buying signal: ${signal}.`, `Có dấu hiệu muốn mua: ${signal}.`)
        : say(
            'Asks about price, a demo or a start date.',
            'Hỏi giá, xin demo hoặc nêu ngày bắt đầu.',
          ),
    );
    if (lead.budget) score += 5;
    if (lead.timeline && STRONG_INTENT.test(lead.timeline)) score += 5;
  }
  // Without a word about buying, a good fit is worth a follow-up, not an alert: at most Warm.
  const onlyLooking = !signal && !STRONG_INTENT.test(said);
  if (onlyLooking) score = Math.min(score, 70);
  if (onlyLooking && WEAK_INTENT.test(said)) {
    reasons.push(
      say(
        'Only looking for now: no budget, no date.',
        'Mới tìm hiểu: chưa có ngân sách, chưa có thời hạn.',
      ),
    );
  }

  const dealBreaker = rubric.disqualifiers.find((name) => matches(name, text));
  if (dealBreaker) {
    score -= 50;
    reasons.push(
      say(`Matches a deal-breaker: ${dealBreaker}.`, `Rơi vào điều loại trừ: ${dealBreaker}.`),
    );
  }

  // Junk is for spam, fakes and deal-breakers. Anyone else who is a poor fit is Cold, not Junk.
  score = Math.max(dealBreaker ? 0 : 25, Math.min(100, score));
  if (reasons.length === 0) {
    reasons.push(say('Not enough information to tell.', 'Chưa đủ thông tin để đánh giá.'));
  }
  return {
    score,
    tier: tierOf(score),
    isSpam: false,
    confidence: Math.min(0.95, 0.35 + 0.1 * facts),
    reasons: reasons.slice(0, 8),
    facts,
  };
}
