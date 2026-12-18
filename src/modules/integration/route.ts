import { ErrorCode } from '@velo/shared';
import { Hono } from 'hono';

import { rootLogger } from '../../libs/logger.js';
import { fail, success } from '../../utils/response.js';
import { isValidDateString } from './cache-dates.js';
import {
  listProviderCacheStats,
  startProviderCache,
} from './cache.js';
import {
  getGalleryFileById,
  getGalleryFolder,
  listGalleryDates,
  listGalleryImagesByDate,
} from './gallery.js';
import { findPicProvider } from './providers/index.js';
import {
  fetchProviderImageBySource,
  getProviderAvailability,
  handleRandomPicRequest,
  listPicProviders,
  searchCachedPics,
} from './service.js';

export const integrationRoute = new Hono();

integrationRoute.get('/pic/providers', async (c) => {
  c.header('Cache-Control', 'no-store');
  const providers = await getProviderAvailability(
    { signal: c.req.raw.signal },
    c.req.query('provider') || undefined,
  );
  return c.json(success(providers));
});

integrationRoute.get('/pic/providers/list', (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(listPicProviders()));
});

integrationRoute.get('/pic/cache/stats', (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(listProviderCacheStats()));
});

integrationRoute.post('/pic/cache', async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = body as Record<string, unknown>;
  const getString = (key: string) =>
    typeof record[key] === 'string' ? (record[key] as string) : undefined;
  const result = startProviderCache({
    provider: getString('provider'),
    preset: getString('preset'),
    startDate: getString('startDate'),
    endDate: getString('endDate'),
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.job));
});

integrationRoute.get('/pic/search', (c) => {
  c.header('Cache-Control', 'no-store');
  const result = searchCachedPics({
    category: c.req.query('category'),
    keyword: c.req.query('keyword'),
    provider: c.req.query('provider') ?? c.req.query('source'),
    page: c.req.query('page'),
    pageSize: c.req.query('pageSize'),
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.data));
});

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : Number.NaN;
}

integrationRoute.get('/gallery', (c) => {
  c.header('Cache-Control', 'no-store');
  const page = parsePositiveInt(c.req.query('page'), 1);
  const pageSize = parsePositiveInt(c.req.query('pageSize'), 20);
  if (Number.isNaN(page) || Number.isNaN(pageSize) || pageSize > 100) {
    return c.json(fail('invalidPagination', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(listGalleryDates(page, pageSize)));
});

integrationRoute.get('/gallery/date', (c) => {
  c.header('Cache-Control', 'no-store');
  const date = c.req.query('date')?.trim() ?? '';
  if (!isValidDateString(date)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const page = parsePositiveInt(c.req.query('page'), 1);
  const pageSize = parsePositiveInt(c.req.query('pageSize'), 100);
  if (Number.isNaN(page) || Number.isNaN(pageSize) || pageSize > 500) {
    return c.json(fail('invalidPagination', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(listGalleryImagesByDate(date, page, pageSize)));
});

integrationRoute.get('/gallery/folder', (c) => {
  c.header('Cache-Control', 'no-store');
  const provider = findPicProvider(c.req.query('provider') ?? c.req.query('source') ?? '');
  if (!provider) {
    return c.json(fail('invalidProvider', ErrorCode.ValidationFailed), 400);
  }
  const seriesId = c.req.query('seriesId')?.trim() ?? '';
  if (!seriesId || seriesId.length > 500) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const result = getGalleryFolder(provider.key, seriesId);
  if (!result) {
    return c.json(fail('galleryFolderNotFound', ErrorCode.ResourceNotFound), 404);
  }
  return c.json(success(result));
});

integrationRoute.get('/pic/file/:id/image', async (c) => {
  c.header('Cache-Control', 'no-store');
  const id = parsePositiveInt(c.req.param('id'), 0);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return c.json(fail('invalidFileId', ErrorCode.ValidationFailed), 400);
  }
  const row = getGalleryFileById(id);
  if (!row?.remoteUrl) {
    return c.json(fail('fileNotFound', ErrorCode.ResourceNotFound), 404);
  }
  try {
    const image = await fetchProviderImageBySource(
      row.source,
      row.remoteUrl,
      c.req.raw.signal,
    );
    return new Response(image.body, {
      status: 200,
      headers: {
        'Content-Type': image.contentType,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    rootLogger.error({ err: error, fileId: id }, 'external gallery image proxy failed');
    return c.json(fail('fetchExternalFileFailed', ErrorCode.ExternalServiceFailed), 502);
  }
});

integrationRoute.get('/pic/random', async (c) => {
  c.header('Cache-Control', 'no-store');
  const result = await handleRandomPicRequest({
    category: c.req.query('category'),
    keyword: c.req.query('keyword'),
    provider: c.req.query('provider') ?? c.req.query('source'),
    mode: c.req.query('mode'),
    refresh: c.req.query('refresh'),
    accept: c.req.header('Accept'),
    secFetchDest: c.req.header('Sec-Fetch-Dest'),
    signal: c.req.raw.signal,
  });

  if (!result.ok) {
    if (result.error) {
      rootLogger.error({ err: result.error }, 'random integration pic failed');
    }
    return c.json(fail(result.message, result.code), result.status);
  }

  if (result.kind === 'image') {
    return new Response(result.body, {
      status: 200,
      headers: {
        'Content-Type': result.contentType,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  return c.json(success(result.pic));
});
