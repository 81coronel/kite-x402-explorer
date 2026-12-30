import type { ServiceManifest, ServiceStatus } from '../types/service.js';

// URL parsing alone normalizes empty delimiters and backslashes.
const BASE_URL_PATTERN = /^https:\/\/[^/\\\s?#@]+$/;

/** The registry schema requires base_url for testnet and live services. */
export function baseUrlRequired(status: ServiceStatus): boolean {
  return status !== 'draft';
}

// Names that only resolve on the author's own machine or network.
const LOCAL_NAME = /(?:^|\.)(?:localhost|local|internal|home\.arpa)$/;

// Not reachable from the public internet; the same ranges the explorer's own
// probe refuses (server/outbound.ts).
const NON_PUBLIC_V4: [number, number][] = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.168.0.0', 16], ['192.0.0.0', 24], ['192.0.2.0', 24], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
].map(([ip, bits]) => [ipv4(ip as string)!, bits as number]);

function ipv4(host: string): number | null {
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)) return null;
  return parts.reduce((n, p) => n * 256 + Number(p), 0);
}

/** First 16-bit group of a bracketed IPv6 host as URL writes it (compressed, lower case). */
function ipv6FirstGroups(host: string): [number, number] | null {
  if (!host.startsWith('[')) return null;
  const groups = host.slice(1, -1).split('::')[0].split(':').filter(Boolean);
  return [parseInt(groups[0] ?? '0', 16), parseInt(groups[1] ?? '0', 16)];
}

/**
 * Kite Passport fetches base_url + path from its own servers (registry
 * CONTRIBUTING.md), so a host that only exists on the author's machine or
 * network can never be called.
 */
function isPublicHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (LOCAL_NAME.test(host)) return false;
  const v4 = ipv4(host);
  if (v4 !== null) return !NON_PUBLIC_V4.some(([net, bits]) => Math.floor(v4 / 2 ** (32 - bits)) === Math.floor(net / 2 ** (32 - bits)));
  const v6 = ipv6FirstGroups(host);
  if (v6 !== null) {
    // Only global unicast 2000::/3 is public; 2001:db8::/32 is for documentation.
    return (v6[0] & 0xe000) === 0x2000 && !(v6[0] === 0x2001 && v6[1] === 0x0db8);
  }
  return true;
}

/** Returns why the text is not a valid base_url, or null when it is valid or empty. */
export function baseUrlProblem(text: string): string | null {
  if (text === '') return null;
  if (!BASE_URL_PATTERN.test(text) || !URL.canParse(text)) {
    return 'Use the https origin only, such as https://api.example.com (no credentials, path, trailing slash, query or fragment)';
  }
  if (!isPublicHost(new URL(text).hostname)) {
    return 'Use a public host: Kite Passport calls base_url from its own servers, so localhost, private network and reserved addresses cannot be reached';
  }
  return null;
}

/** Sets base_url from the field text; an empty field removes the key instead of writing "". */
export function withBaseUrl(manifest: ServiceManifest, text: string): ServiceManifest {
  const { base_url: _previous, ...rest } = manifest;
  return text === '' ? rest : { ...rest, base_url: text };
}
