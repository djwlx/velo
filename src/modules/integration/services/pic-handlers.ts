import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { rootLogger } from '../../../libs/logger.js';
import { readJsonRecord } from '../../../utils/request.js';
import { fail, success } from '../../../utils/response.js';
import { findPicProvider } from '../providers/index.js';
import { getStringField, parsePositiveInt } from '../utils/request.js';
import { getAutoUpdateStatus, runAutoUpdateNow, updateAutoUpdateConfig } from './auto-update.js';
import { cleanupPicCache } from './cache-cleanup.js';
import { listProviderCacheStats, startProviderCache } from './cache.js';
import { openExternalFile } from './external-file.js';
import { getGalleryFileById } from './gallery.js';
import { handleRandomPicRequest } from './pic.js';
import { getProviderAvailability, listPicProviders } from './providers.js';
import { searchCachedPics } from './search.js';
import { getTagJob, startPicTagging } from './tagging.js';

export const listProvidersHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const providers = await getProviderAvailability(
    { signal: c.req.raw.signal },
    c.req.query('provider') || undefined,
  );
  return c.json(success(providers));
};

export const listProviderOptionsHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(listPicProviders()));
};

export const getProviderCacheStatsHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(listProviderCacheStats()));
};

export const getAutoUpdateStatusHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(getAutoUpdateStatus()));
};

export const updateAutoUpdateConfigHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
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
};

export const runAutoUpdateHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const result = runAutoUpdateNow();
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.data));
};

export const cleanupPicCacheHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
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
};

export const startProviderCacheHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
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
};

export const getTagStatusHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const provider = findPicProvider(c.req.query('provider') ?? '');
  if (!provider) {
    return c.json(fail('invalidProvider', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(getTagJob(provider.key)));
};

export const startPicTaggingHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const result = startPicTagging({
    provider: getStringField(record, 'provider'),
    startDate: getStringField(record, 'startDate'),
    endDate: getStringField(record, 'endDate'),
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.job));
};

export const searchCachedPicsHandler: Handler = (c) => {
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
};

export const getGalleryFileImageHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const id = parsePositiveInt(c.req.param('id'), 0);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return c.json(fail('invalidFileId', ErrorCode.ValidationFailed), 400);
  }
  const row = getGalleryFileById(id);
  if (!row) {
    return c.json(fail('fileNotFound', ErrorCode.ResourceNotFound), 404);
  }
  try {
    const file = await openExternalFile(row);
    return new Response(file.body, {
      status: 200,
      headers: {
        'Content-Type': file.contentType,
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    rootLogger.error({ err: error, fileId: id }, 'external gallery image proxy failed');
    return c.json(fail('fetchExternalFileFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const randomPicHandler: Handler = async (c) => {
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
};
