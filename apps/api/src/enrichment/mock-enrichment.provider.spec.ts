import { MockEnrichmentProvider } from './mock-enrichment.provider';

describe('MockEnrichmentProvider', () => {
  const provider = new MockEnrichmentProvider();

  it('describes a company by what its domain says it does', async () => {
    const freight = await provider.enrich('northwind-freight.com');
    expect(freight.title).toBe(
      'Northwind Freight – freight and logistics services for importers and retailers',
    );
    const bakery = await provider.enrich('corner-bakery.jp');
    expect(bakery.description).toContain('baked goods');
  });

  it('gives the same text for the same domain, and an unreachable case for tests', async () => {
    expect(await provider.enrich('acme.io')).toEqual(await provider.enrich('acme.io'));
    expect((await provider.enrich('unreachable.example.com')).status).toBe('unreachable');
  });
});
