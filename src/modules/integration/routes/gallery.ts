import { ErrorCode } from '@velo/shared';
import { Hono } from 'hono';

import { requirePermission } from '../../../middleware/auth.js';
import { fail, success } from '../../../utils/response.js';
import { isValidDateString } from '../cache-dates.js';
import { findPicProvider } from '../providers/index.js';
import { getLocalDownloadJob, startLocalDownload } from '../services/download.js';
import {
  getGalleryFolder,
  listGalleryDates,
  listGalleryFoldersByDate,
  listGalleryImagesByDate,
  trashGalleryFolders,
} from '../services/gallery.js';
import { getTagJobById, startPicTaggingFolders } from '../services/tagging.js';
import { parsePositiveInt } from './utils.js';

export const galleryRoute = new Hono();

galleryRoute.use('*', requirePermission('admin'));

function parseGalleryProvider(
  raw: string | undefined,
): { ok: true; provider?: string } | { ok: false } {
  const value = raw?.trim();
  if (!value) return { ok: true };
  const provider = findPicProvider(value);
  if (!provider) return { ok: false };
  return { ok: true, provider: provider.key };
}

galleryRoute.get('/', (c) => {
  c.header('Cache-Control', 'no-store');
  const page = parsePositiveInt(c.req.query('page'), 1);
  const pageSize = parsePositiveInt(c.req.query('pageSize'), 20);
  if (Number.isNaN(page) || Number.isNaN(pageSize) || pageSize > 100) {
    return c.json(fail('invalidPagination', ErrorCode.ValidationFailed), 400);
  }
  const provider = parseGalleryProvider(c.req.query('provider'));
  if (!provider.ok) {
    return c.json(fail('invalidProvider', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(listGalleryDates(page, pageSize, provider.provider)));
});

galleryRoute.get('/date', (c) => {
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
  const provider = parseGalleryProvider(c.req.query('provider'));
  if (!provider.ok) {
    return c.json(fail('invalidProvider', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(listGalleryImagesByDate(date, page, pageSize, provider.provider)));
});

galleryRoute.get('/folders', (c) => {
  c.header('Cache-Control', 'no-store');
  const date = c.req.query('date')?.trim() ?? '';
  if (!isValidDateString(date)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const page = parsePositiveInt(c.req.query('page'), 1);
  const pageSize = parsePositiveInt(c.req.query('pageSize'), 12);
  if (Number.isNaN(page) || Number.isNaN(pageSize) || pageSize > 100) {
    return c.json(fail('invalidPagination', ErrorCode.ValidationFailed), 400);
  }
  const provider = parseGalleryProvider(c.req.query('provider'));
  if (!provider.ok) {
    return c.json(fail('invalidProvider', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(listGalleryFoldersByDate(date, page, pageSize, provider.provider)));
});

galleryRoute.post('/trash', async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const rawFolders = (body as Record<string, unknown>).folders;
  if (!Array.isArray(rawFolders) || !rawFolders.length) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const unique = new Map<string, { provider: string; seriesId: string }>();
  for (const item of rawFolders) {
    if (!item || typeof item !== 'object') {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    const record = item as Record<string, unknown>;
    const provider = findPicProvider(typeof record.provider === 'string' ? record.provider : '');
    if (!provider) {
      return c.json(fail('invalidProvider', ErrorCode.ValidationFailed), 400);
    }
    const seriesId = typeof record.seriesId === 'string' ? record.seriesId.trim() : '';
    if (!seriesId || seriesId.length > 500) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    unique.set(`${provider.key}\u0000${seriesId}`, {
      provider: provider.key,
      seriesId,
    });
  }
  if (unique.size > 200) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(trashGalleryFolders([...unique.values()])));
});

galleryRoute.get('/folder', (c) => {
  c.header('Cache-Control', 'no-store');
  const provider = findPicProvider(c.req.query('provider') ?? '');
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

galleryRoute.get('/tag/status', (c) => {
  c.header('Cache-Control', 'no-store');
  const id = c.req.query('id')?.trim() ?? '';
  if (!id) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(getTagJobById(id)));
});

galleryRoute.post('/tag', async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const folders = (body as Record<string, unknown>).folders;
  const result = startPicTaggingFolders({
    folders: Array.isArray(folders)
      ? (folders as Array<{ provider?: string; seriesId?: string }>)
      : undefined,
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.job));
});

galleryRoute.get('/download/status', (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(getLocalDownloadJob()));
});

galleryRoute.post('/download', async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const folders = (body as Record<string, unknown>).folders;
  const result = startLocalDownload({
    folders: Array.isArray(folders)
      ? (folders as Array<{ provider?: string; seriesId?: string }>)
      : undefined,
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.job));
});
