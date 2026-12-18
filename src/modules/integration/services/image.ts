import { readLocalImage } from './local-files.js';
import { DEFAULT_USER_AGENT } from '../providers/http.js';
import { findPicProvider } from '../providers/index.js';
import type { PicItem } from '../types.js';

const IMAGE_REQUEST_HEADERS: Record<string, string> = {
  Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
  'Sec-Fetch-Dest': 'image',
  'Sec-Fetch-Mode': 'no-cors',
  'Sec-Fetch-Site': 'cross-site',
  'User-Agent': DEFAULT_USER_AGENT,
};

type ImageFetchResult =
  | { ok: true; body: NonNullable<Response['body']>; contentType: string }
  | { ok: false; status: number };

async function requestImage(
  url: string,
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<ImageFetchResult> {
  const upstream = await fetch(url, {
    headers,
    ...(signal ? { signal } : {}),
  });
  if (!upstream.ok || !upstream.body) {
    return { ok: false, status: upstream.status };
  }
  return {
    ok: true,
    body: upstream.body,
    contentType: upstream.headers.get('content-type') ?? 'image/jpeg',
  };
}

export async function fetchProviderImageBySource(
  providerKey: string,
  url: string,
  signal?: AbortSignal,
): Promise<{ body: NonNullable<Response['body']>; contentType: string }> {
  const provider = findPicProvider(providerKey);
  if (provider?.referer) {
    const withReferer = await requestImage(
      url,
      { ...IMAGE_REQUEST_HEADERS, Referer: provider.referer },
      signal,
    );
    if (withReferer.ok) return { body: withReferer.body, contentType: withReferer.contentType };
    // 部分图片 CDN 会因为 Referer 不匹配返回 403，去掉 Referer 再试一次。
    if (withReferer.status === 403) {
      const withoutReferer = await requestImage(url, IMAGE_REQUEST_HEADERS, signal);
      if (withoutReferer.ok) {
        return { body: withoutReferer.body, contentType: withoutReferer.contentType };
      }
      throw new Error(`image fetch failed (${providerKey}): ${withoutReferer.status}`);
    }
    throw new Error(`image fetch failed (${providerKey}): ${withReferer.status}`);
  }

  const upstream = await requestImage(url, IMAGE_REQUEST_HEADERS, signal);
  if (!upstream.ok) {
    throw new Error(`image fetch failed (${providerKey}): ${upstream.status}`);
  }
  return { body: upstream.body, contentType: upstream.contentType };
}

export async function fetchPicImage(
  pic: Pick<PicItem, 'provider' | 'url' | 'localPath'>,
  signal?: AbortSignal,
): Promise<{ body: NonNullable<Response['body']>; contentType: string }> {
  if (pic.localPath) {
    const local = await readLocalImage(pic.localPath, signal);
    if (local) return local;
  }
  return fetchProviderImageBySource(pic.provider, pic.url, signal);
}
