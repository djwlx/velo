import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import { shuffled } from '../providers/utils.js';
import { cachedRowToPicItem, findRandomCachedPic } from '../repositories/external-files.js';
import type { CachedPicRow } from '../repositories/external-files.js';
import { parseRandomPicQuery } from '../schema.js';
import { getDisabledPicProviderKeys } from '../settings.js';
import type { PicItem } from '../types.js';
import { fetchExternalRowImage, saveExternalImageBodyAsync } from './image.js';
import { selectPicProviders } from './providers.js';

export type RandomPicOptions = {
  excludeProviderKeys?: ReadonlySet<string>;
};

export type RandomPicRequest = {
  category?: string;
  keyword?: string;
  provider?: string;
  mode?: string;
  signal?: AbortSignal;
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

const MAX_IMAGE_ATTEMPTS = 8;
const REQUEST_BUDGET_MS = 28_000;

export async function getRandomPicRow(
  query: { category?: 1 | 2; keyword?: string; provider?: string },
  options: RandomPicOptions = {},
): Promise<CachedPicRow | null> {
  const disabledProviders = getDisabledPicProviderKeys();
  const candidates = shuffled(selectPicProviders(query)).filter(
    (provider) =>
      !disabledProviders.has(provider.key) && !options.excludeProviderKeys?.has(provider.key),
  );
  if (!candidates.length) return null;

  try {
    return (
      findRandomCachedPic({
        providerKeys: candidates.map((provider) => provider.key),
        ...(query.category ? { category: query.category } : {}),
        ...(query.keyword ? { keyword: query.keyword } : {}),
      }) ?? null
    );
  } catch (error) {
    rootLogger.error({ err: error }, 'read cached integration pic failed');
    return null;
  }
}

export async function getRandomPic(
  query: { category?: 1 | 2; keyword?: string; provider?: string },
  options: RandomPicOptions = {},
): Promise<PicItem | null> {
  const row = await getRandomPicRow(query, options);
  return row ? cachedRowToPicItem(row) : null;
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
    if (request.mode === 'json') {
      const pic = await getRandomPic(parsed.value);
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
      const row = await getRandomPicRow(parsed.value, {
        excludeProviderKeys: failedProviders,
      });
      if (!row) break;
      try {
        const image = await fetchExternalRowImage(row, signal);
        if (image.fromLocal) {
          return {
            ok: true,
            kind: 'image',
            body: image.body,
            contentType: image.contentType,
          };
        }
        const [responseBody, saveBody] = image.body.tee();
        saveExternalImageBodyAsync(row, saveBody, image.contentType);
        return {
          ok: true,
          kind: 'image',
          body: responseBody,
          contentType: image.contentType,
        };
      } catch (error) {
        lastError = error;
        failedProviders.add(row.source);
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
