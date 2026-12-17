import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../i18n/index.js';
import { DEFAULT_USER_AGENT } from './providers/http.js';
import { findPicProvider, picProviders } from './providers/index.js';
import { shuffled } from './providers/utils.js';
import { parseRandomPicQuery } from './schema.js';
import type { PicCategory, PicItem, PicProvider } from './types.js';

export type RandomPicOptions = {
  signal?: AbortSignal;
};

export type RandomPicRequest = {
  category?: string;
  keyword?: string;
  provider?: string;
  mode?: string;
  accept?: string;
  secFetchDest?: string;
  signal?: AbortSignal;
};

export type ProviderAvailability = {
  provider: string;
  providerName: string;
  category: PicCategory;
  available: boolean;
};

export type RandomPicServiceResult =
  | { ok: true; kind: 'json'; pic: PicItem }
  | { ok: true; kind: 'image'; body: NonNullable<Response['body']>; contentType: string }
  | {
      ok: false;
      status: 400 | 404 | 502;
      code: ErrorCode;
      message: MessageKey;
      error?: unknown;
    };

export function selectPicProviders(query: {
  category?: number;
  provider?: string;
}): PicProvider[] {
  return picProviders.filter((provider) => {
    if (query.category !== undefined && provider.category !== query.category) return false;
    if (query.provider !== undefined && provider.key !== query.provider) return false;
    return true;
  });
}

export async function getRandomPic(
  query: { category?: 1 | 2; keyword?: string; provider?: string },
  options: RandomPicOptions = {},
): Promise<PicItem | null> {
  const candidates = shuffled(selectPicProviders(query));
  if (!candidates.length) return null;

  let failures = 0;
  let lastError: unknown;
  for (const provider of candidates) {
    try {
      const pic = await provider.random({
        ...(query.keyword ? { keyword: query.keyword } : {}),
        ...(options.signal ? { signal: options.signal } : {}),
      });
      if (!pic) continue;
      return {
        provider: provider.key,
        providerName: provider.name,
        category: provider.category,
        ...pic,
      };
    } catch (error) {
      failures += 1;
      lastError = error;
    }
  }

  if (failures === candidates.length && lastError) throw lastError;
  return null;
}

function shouldReturnImage(request: Pick<RandomPicRequest, 'mode' | 'accept' | 'secFetchDest'>) {
  const mode = request.mode;
  if (mode === 'image') return true;
  if (mode === 'json') return false;
  const accept = request.accept ?? '';
  return (
    request.secFetchDest === 'image' ||
    accept.startsWith('image/') ||
    accept.includes('text/html')
  );
}

async function fetchProviderImage(
  pic: PicItem,
  signal?: AbortSignal,
): Promise<{ body: NonNullable<Response['body']>; contentType: string }> {
  const provider = findPicProvider(pic.provider);
  const headers: Record<string, string> = { 'User-Agent': DEFAULT_USER_AGENT };
  if (provider?.referer) headers.Referer = provider.referer;
  const upstream = await fetch(pic.url, {
    headers,
    ...(signal ? { signal } : {}),
  });
  if (!upstream.ok || !upstream.body) {
    throw new Error(`image fetch failed: ${upstream.status}`);
  }
  return {
    body: upstream.body,
    contentType: upstream.headers.get('content-type') ?? 'image/jpeg',
  };
}

export async function getProviderAvailability(
  options: RandomPicOptions = {},
): Promise<ProviderAvailability[]> {
  return Promise.all(
    picProviders.map(async (provider) => {
      let available = false;
      try {
        available = await provider.isAvailable(options);
      } catch {
        available = false;
      }
      return {
        provider: provider.key,
        providerName: provider.name,
        category: provider.category,
        available,
      };
    }),
  );
}

export async function handleRandomPicRequest(
  request: RandomPicRequest,
): Promise<RandomPicServiceResult> {
  const parsed = parseRandomPicQuery({
    category: request.category,
    keyword: request.keyword,
    provider: request.provider,
  });
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: parsed.message,
    };
  }

  try {
    const pic = await getRandomPic(parsed.value, {
      ...(request.signal ? { signal: request.signal } : {}),
    });
    if (!pic) {
      return {
        ok: false,
        status: 404,
        code: ErrorCode.ResourceNotFound,
        message: 'noRandomPic',
      };
    }

    if (!shouldReturnImage(request)) {
      return { ok: true, kind: 'json', pic };
    }

    const image = await fetchProviderImage(pic, request.signal);
    return {
      ok: true,
      kind: 'image',
      body: image.body,
      contentType: image.contentType,
    };
  } catch (error) {
    return {
      ok: false,
      status: 502,
      code: ErrorCode.ExternalServiceFailed,
      message: 'fetchRandomPicFailed',
      error,
    };
  }
}
