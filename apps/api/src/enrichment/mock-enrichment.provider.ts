import { createHash } from 'node:crypto';
import type { EnrichmentData, EnrichmentProvider } from './enrichment.provider';

/** Words in a domain that say what the company does, so made-up info still reads true. */
const BY_KEYWORD: [RegExp, string][] = [
  [
    /freight|cargo|logist|shipping|spedition|fracht|express|port|supply|distribution|coldchain|harbour|transport/,
    'freight and logistics services for importers and retailers',
  ],
  [/bakery|cafe|coffee|food|kitchen/, 'baked goods and catering for local customers'],
  [/dental|clinic|health|care/, 'dental and health care for families'],
  [/design|studio|creative|pixel|agency/, 'design and branding for small businesses'],
  [/software|tech|labs|cloud|data/, 'business software for mid-size companies'],
];

const FALLBACK = [
  'software for logistics teams',
  'managed IT services for clinics',
  'wholesale building materials',
  'payroll software for small businesses',
];

/** Repeatable made-up company info: the same domain always gives the same text. No network. */
export class MockEnrichmentProvider implements EnrichmentProvider {
  readonly name = 'mock';

  enrich(domain: string): Promise<EnrichmentData> {
    // A domain that says "unreachable" lets a test or a demo show that case.
    if (domain.startsWith('unreachable.')) {
      return Promise.resolve({ status: 'unreachable', title: null, description: null, text: '' });
    }
    const label = domain.split('.')[0]!;
    const known = BY_KEYWORD.find(([pattern]) => pattern.test(label))?.[1];
    const pick = createHash('sha256').update(domain).digest().readUInt8(0) % FALLBACK.length;
    const industry = known ?? FALLBACK[pick]!;
    const company = label
      .split('-')
      .map((word) => word.replace(/^./, (c) => c.toUpperCase()))
      .join(' ');
    const about = `${company} provides ${industry}.`;
    return Promise.resolve({
      status: 'ok',
      title: `${company} – ${industry}`,
      description: about,
      text: `${about} Customers in more than 20 countries. Book a demo or contact sales.`,
    });
  }
}
