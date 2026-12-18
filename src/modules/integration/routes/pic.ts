import { ErrorCode } from '@velo/shared';
import { Hono } from 'hono';

import { rootLogger } from '../../../libs/logger.js';
import { requirePermission } from '../../../middleware/auth.js';
import { fail, success } from '../../../utils/response.js';
import { findPicProvider } from '../providers/index.js';
import {
  getAutoUpdateStatus,
  runAutoUpdateNow,
  updateAutoUpdateConfig,
} from '../services/auto-update.js';
import { cleanupPicCache } from '../services/cache-cleanup.js';
import { listProviderCacheStats, startProviderCache } from '../services/cache.js';
import { getGalleryFileById } from '../services/gallery.js';
import { fetchProviderImageBySource, saveExternalImageBodyAsync } from '../services/image.js';
import { readLocalImage } from '../services/local-files.js';
import { handleRandomPicRequest } from '../services/pic.js';
import { getProviderAvailability, listPicProviders } from '../services/providers.js';
import { searchCachedPics } from '../services/search.js';
import { getTagJob, startPicTagging } from '../services/tagging.js';
import { getStringField, parsePositiveInt } from './utils.js';

export const picRoute = new Hono();

picRoute.get('/providers', async (c) => {
  c.header('Cache-Control', 'no-store');
  const providers = await getProviderAvailability(
    { signal: c.req.raw.signal },
    c.req.query('provider') || undefined,
  );
  return c.json(success(providers));
});

picRoute.get('/providers/list', (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(listPicProviders()));
});

picRoute.get('/cache/stats', (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(listProviderCacheStats()));
});

picRoute.get('/auto-update', (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(getAutoUpdateStatus()));
});

picRoute.put('/auto-update', async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = body as Record<string, unknown>;
  if (record.enabled !== undefined && typeof record.enabled !== 'boolean') {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  if (record.mailNotify !== undefined && typeof record.mailNotify !== 'boolean') {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  if (record.messageNotify !== undefined && typeof record.messageNotify !== 'boolean') {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  if (record.providers !== undefined && !Array.isArray(record.providers)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const result = updateAutoUpdateConfig({
    ...(record.enabled !== undefined ? { enabled: record.enabled as boolean } : {}),
    ...(record.mailNotify !== undefined ? { mailNotify: record.mailNotify as boolean } : {}),
    ...(record.messageNotify !== undefined
      ? { messageNotify: record.messageNotify as boolean }
      : {}),
    ...(record.providers !== undefined ? { providers: record.providers as string[] } : {}),
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.status));
});

picRoute.post('/auto-update/run', (c) => {
  c.header('Cache-Control', 'no-store');
  const result = runAutoUpdateNow();
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.data));
});

picRoute.post('/cache/cleanup', async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = body as Record<string, unknown>;
  const rawMode = getStringField(record, 'mode');
  const rawDays = record.days;
  const days =
    typeof rawDays === 'number'
      ? rawDays
      : typeof rawDays === 'string' && rawDays.trim()
        ? Number(rawDays)
        : undefined;
  const result = await cleanupPicCache({
    mode: rawMode,
    days,
    provider: getStringField(record, 'provider'),
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.data));
});

picRoute.post('/cache', async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = body as Record<string, unknown>;
  const result = startProviderCache({
    provider: getStringField(record, 'provider'),
    preset: getStringField(record, 'preset'),
    startDate: getStringField(record, 'startDate'),
    endDate: getStringField(record, 'endDate'),
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.job));
});

picRoute.get('/tag/status', requirePermission('admin'), (c) => {
  c.header('Cache-Control', 'no-store');
  const provider = findPicProvider(c.req.query('provider') ?? '');
  if (!provider) {
    return c.json(fail('invalidProvider', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(getTagJob(provider.key)));
});

picRoute.post('/tag', requirePermission('admin'), async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = body as Record<string, unknown>;
  const result = startPicTagging({
    provider: getStringField(record, 'provider'),
    startDate: getStringField(record, 'startDate'),
    endDate: getStringField(record, 'endDate'),
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.job));
});

picRoute.get('/search', (c) => {
  c.header('Cache-Control', 'no-store');
  const result = searchCachedPics({
    category: c.req.query('category'),
    keyword: c.req.query('keyword'),
    provider: c.req.query('provider'),
    page: c.req.query('page'),
    pageSize: c.req.query('pageSize'),
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.data));
});

picRoute.get('/file/:id/image', requirePermission('admin'), async (c) => {
  c.header('Cache-Control', 'no-store');
  const id = parsePositiveInt(c.req.param('id'), 0);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return c.json(fail('invalidFileId', ErrorCode.ValidationFailed), 400);
  }
  const row = getGalleryFileById(id);
  if (!row) {
    return c.json(fail('fileNotFound', ErrorCode.ResourceNotFound), 404);
  }
  if (row.localPath) {
    const local = await readLocalImage(row.localPath, c.req.raw.signal);
    if (local) {
      return new Response(local.body, {
        status: 200,
        headers: {
          'Content-Type': row.mimeType || local.contentType,
          'Cache-Control': 'private, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
  }
  if (!row.remoteUrl) {
    return c.json(fail('fileNotFound', ErrorCode.ResourceNotFound), 404);
  }
  try {
    const image = await fetchProviderImageBySource(row.source, row.remoteUrl, c.req.raw.signal);
    // 首次浏览外部图库时顺手落盘，后续请求直接从本地读取，避免反复回源。
    const [body, saveBody] = image.body.tee();
    saveExternalImageBodyAsync(row, saveBody, image.contentType);
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': image.contentType,
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    rootLogger.error({ err: error, fileId: id }, 'external gallery image proxy failed');
    return c.json(fail('fetchExternalFileFailed', ErrorCode.ExternalServiceFailed), 502);
  }
});

picRoute.get('/random', async (c) => {
  c.header('Cache-Control', 'no-store');
  const result = await handleRandomPicRequest({
    category: c.req.query('category'),
    keyword: c.req.query('keyword'),
    provider: c.req.query('provider'),
    mode: c.req.query('mode'),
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
