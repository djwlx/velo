import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { readJsonRecord } from '../../../utils/request.js';
import { fail, success } from '../../../utils/response.js';
import { findPicProvider } from '../providers/index.js';
import { isValidDateString } from '../utils/cache-dates.js';
import { parsePositiveInt } from '../utils/request.js';
import { getLocalDownloadJob, startLocalDownload } from './download.js';
import {
  getGalleryFolder,
  listGalleryDates,
  listGalleryFoldersByDate,
  listGalleryImagesByDate,
  trashGalleryFolders,
} from './gallery.js';
import { getTagJobById, startPicTaggingFolders } from './tagging.js';

function parseGalleryProvider(
  raw: string | undefined,
): { ok: true; provider?: string } | { ok: false } {
  const value = raw?.trim();
  if (!value) return { ok: true };
  const provider = findPicProvider(value);
  if (!provider) return { ok: false };
  return { ok: true, provider: provider.key };
}

export const listGalleryDatesHandler: Handler = (c) => {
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
};

export const listGalleryImagesByDateHandler: Handler = (c) => {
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
};

export const listGalleryFoldersByDateHandler: Handler = (c) => {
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
};

export const trashGalleryFoldersHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const rawFolders = record.folders;
  if (!Array.isArray(rawFolders) || !rawFolders.length) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const unique = new Map<string, { provider: string; seriesId: string }>();
  for (const item of rawFolders) {
    if (!item || typeof item !== 'object') {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    const folder = item as Record<string, unknown>;
    const provider = findPicProvider(typeof folder.provider === 'string' ? folder.provider : '');
    if (!provider) {
      return c.json(fail('invalidProvider', ErrorCode.ValidationFailed), 400);
    }
    const seriesId = typeof folder.seriesId === 'string' ? folder.seriesId.trim() : '';
    if (!seriesId || seriesId.length > 500) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    unique.set(`${provider.key}\u0000${seriesId}`, { provider: provider.key, seriesId });
  }
  if (unique.size > 200) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(trashGalleryFolders([...unique.values()])));
};

export const getGalleryFolderHandler: Handler = (c) => {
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
};

export const getGalleryTagStatusHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const id = c.req.query('id')?.trim() ?? '';
  if (!id) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(getTagJobById(id)));
};

export const startGalleryTaggingHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const folders = record.folders;
  const result = startPicTaggingFolders({
    folders: Array.isArray(folders)
      ? (folders as Array<{ provider?: string; seriesId?: string }>)
      : undefined,
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.job));
};

export const getGalleryDownloadStatusHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(getLocalDownloadJob()));
};

export const startGalleryDownloadHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const folders = record.folders;
  const result = startLocalDownload({
    folders: Array.isArray(folders)
      ? (folders as Array<{ provider?: string; seriesId?: string }>)
      : undefined,
  });
  if (!result.ok) {
    return c.json(fail(result.message, result.code), result.status);
  }
  return c.json(success(result.job));
};
