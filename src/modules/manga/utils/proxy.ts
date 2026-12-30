import type { MangaProviderKey } from '../types.js';

const MAX_PROXY_IMAGE_URL_LENGTH = 4096;
const PRIVATE_HOST_SUFFIXES = ['.localhost', '.local'];

function isPrivateIpv4(hostname: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!match) return false;
  const parts = match.slice(1).map(Number);
  if (parts.some((part) => part > 255)) return true;
  const [first, second] = parts;
  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    first >= 224 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}

function isPrivateHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return true;
  if (host === 'localhost' || PRIVATE_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return true;
  }
  // 拒绝 IPv6 字面量，避免绕过内网地址判断。
  if (host.startsWith('[') || host.includes(':')) return true;
  return isPrivateIpv4(host);
}

export function buildMangaProxyImageUrl(provider: MangaProviderKey, url: string): string {
  const query = new URLSearchParams({ provider, url });
  return `/api/manga/image?${query.toString()}`;
}

export function isSafeMangaProxyImageUrl(value: string): boolean {
  if (!value || value.length > MAX_PROXY_IMAGE_URL_LENGTH) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== '80' && url.port !== '443') return false;
  return !isPrivateHostname(url.hostname);
}
