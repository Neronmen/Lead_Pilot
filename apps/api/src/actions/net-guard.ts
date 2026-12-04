import { isIP } from 'node:net';
import { lookup } from 'node:dns/promises';
import { isPublicAddress } from '../common/net/address-policy';

/**
 * Outgoing calls go to addresses an admin typed. Without a check, a "webhook" could point at
 * `http://169.254.169.254/` (a cloud's secret service) or at our own database: SSRF. So only
 * https, and never a private, loopback or link-local address.
 */

/**
 * True for an address that is not on the public internet (every spelling). The ranges live in
 * one place, common/net/address-policy.ts, shared with enrichment.
 */
export function isPrivateAddress(address: string): boolean {
  return !isPublicAddress(address);
}

/** The name alone is enough to refuse: no DNS needed (also used when an integration is saved). */
export function isInternalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (isIP(host) || host.includes(':')) return isPrivateAddress(host);
  return (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    !host.includes('.')
  );
}

export class UrlNotAllowedError extends Error {
  constructor() {
    super('url_not_allowed');
    this.name = 'UrlNotAllowedError';
  }
}

/** Parses and checks an address without the network: https only, and not an internal name. */
export function checkWebhookUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UrlNotAllowedError();
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    isInternalHostname(url.hostname)
  ) {
    throw new UrlNotAllowedError();
  }
  return url;
}

/** Right before sending: the name must also resolve only to public addresses. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  const url = checkWebhookUrl(raw);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!isIP(host)) {
    const addresses = await lookup(host, { all: true }).catch(() => []);
    if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
      throw new UrlNotAllowedError();
    }
  }
  return url;
}
