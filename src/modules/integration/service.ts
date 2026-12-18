import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../i18n/index.js';
import { rootLogger } from '../../libs/logger.js';
import { DEFAULT_USER_AGENT } from './providers/http.js';
import { findPicProvider, picProviders } from './providers/index.js';
import { shuffled } from './providers/utils.js';
import {
  cachedRowToPicItem,
  cachedRowToSearchItem,
  findRandomCachedPic,
  listCachedPics,
} from './repository.js';
import type { CachedPicSearchItem } from './repository.js';
import { parsePicSearchQuery, parseRandomPicQuery } from './schema.js';
import { getDisabledPicProviderKeys } from './settings.js';
import type { PicCategory, PicItem, PicProvider } from './types.js';

export type RandomPicOptions = {
  signal?: AbortSignal;
  excludeProviderKeys?: ReadonlySet<string>;
  refresh?: boolean;
};

const MAX_IMAGE_ATTEMPTS = 8;
const REQUEST_BUDGET_MS = 28_000;
const IMAGE_REQUEST_HEADERS: Record<string, string> = {
  Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
  'Sec-Fetch-Dest': 'image',
  'Sec-Fetch-Mode': 'no-cors',
  'Sec-Fetch-Site': 'cross-site',
  'User-Agent': DEFAULT_USER_AGENT,
};

export type RandomPicRequest = {
  category?: string;
  keyword?: string;
  provider?: string;
  mode?: string;
  refresh?: string;
  accept?: string;
  secFetchDest?: string;
  signal?: AbortSignal;
};

export type ProviderAvailability = {
  provider: string;
  providerName: string;
  category: PicCategory;
  available: boolean;
  enabled: boolean;
};

export type ProviderSummary = {
  provider: string;
  providerName: string;
  category: PicCategory;
  enabled: boolean;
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
  const disabledProviders = getDisabledPicProviderKeys();
  const candidates = shuffled(selectPicProviders(query)).filter(
    (provider) =>
      !disabledProviders.has(provider.key) && !options.excludeProviderKeys?.has(provider.key),
  );
  if (!candidates.length) return null;

  try {
    const cached = findRandomCachedPic({
      providerKeys: candidates.map((provider) => provider.key),
      ...(query.category ? { category: query.category } : {}),
      ...(query.keyword ? { keyword: query.keyword } : {}),
    });
    return cached ? cachedRowToPicItem(cached) : null;
  } catch (error) {
    rootLogger.error({ err: error }, 'read cached integration pic failed');
    return null;
  }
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

async function fetchProviderImage(
  pic: PicItem,
  signal?: AbortSignal,
): Promise<{ body: NonNullable<Response['body']>; contentType: string }> {
  return fetchProviderImageBySource(pic.provider, pic.url, signal);
}

function createRequestSignal(externalSignal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_BUDGET_MS);
  const abort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', abort, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', abort);
    },
  };
}

async function checkProviderAvailability(
  provider: PicProvider,
  disabledProviders: ReadonlySet<string>,
  options: RandomPicOptions,
): Promise<ProviderAvailability> {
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
    enabled: !disabledProviders.has(provider.key),
  };
}

export function listPicProviders(): ProviderSummary[] {
  const disabledProviders = getDisabledPicProviderKeys();
  return picProviders.map((provider) => ({
    provider: provider.key,
    providerName: provider.name,
    category: provider.category,
    enabled: !disabledProviders.has(provider.key),
  }));
}

export async function getProviderAvailability(
  options: RandomPicOptions = {},
  providerKey?: string,
): Promise<ProviderAvailability[]> {
  const disabledProviders = getDisabledPicProviderKeys();
  const providers = providerKey
    ? picProviders.filter((provider) => provider.key === providerKey)
    : picProviders;
  return Promise.all(
    providers.map((provider) =>
      checkProviderAvailability(provider, disabledProviders, options),
    ),
  );
}

export type PicSearchServiceResult =
  | {
      ok: true;
      data: {
        items: CachedPicSearchItem[];
        total: number;
        page: number;
        pageSize: number;
      };
    }
  | {
      ok: false;
      status: 400;
      code: ErrorCode;
      message: MessageKey;
    };

export function searchCachedPics(input: {
  category?: string;
  keyword?: string;
  provider?: string;
  page?: string;
  pageSize?: string;
}): PicSearchServiceResult {
  const parsed = parsePicSearchQuery(input);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: parsed.message,
    };
  }

  const { rows, total } = listCachedPics(parsed.value);
  return {
    ok: true,
    data: {
      items: rows.map(cachedRowToSearchItem),
      total,
      page: parsed.value.page,
      pageSize: parsed.value.pageSize,
    },
  };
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

  const { signal, cleanup } = createRequestSignal(request.signal);
  try {
    if (!shouldReturnImage(request)) {
      const pic = await getRandomPic(parsed.value, { signal });
      if (!pic) {
        return {
          ok: false,
          status: 404,
          code: ErrorCode.ResourceNotFound,
          message: 'noRandomPic',
        };
      }
      return { ok: true, kind: 'json', pic };
    }

    const failedProviders = new Set<string>();
    let lastError: unknown;
    for (let attempt = 0; attempt < MAX_IMAGE_ATTEMPTS; attempt += 1) {
      const pic = await getRandomPic(parsed.value, {
        signal,
        excludeProviderKeys: failedProviders,
      });
      if (!pic) break;
      try {
        const image = await fetchProviderImage(pic, signal);
        return {
          ok: true,
          kind: 'image',
          body: image.body,
          contentType: image.contentType,
        };
      } catch (error) {
        lastError = error;
        failedProviders.add(pic.provider);
      }
    }

    if (lastError) throw lastError;
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'noRandomPic',
    };
  } catch (error) {
    return {
      ok: false,
      status: 502,
      code: ErrorCode.ExternalServiceFailed,
      message: 'fetchRandomPicFailed',
      error,
    };
  } finally {
    cleanup();
  }
}
