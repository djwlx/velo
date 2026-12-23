import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { readJsonRecord } from '../../../utils/request.js';
import { fail, success } from '../../../utils/response.js';
import { findPicProvider } from '../providers/index.js';
import { parsePositiveInt } from '../utils/request.js';
import { startLocalDownload } from './download.js';
import {
  getGalleryFolder,
  listGalleryAlbums,
  listGalleryFavorites,
  listGalleryImages,
  setGalleryFavorite,
  trashGalleryFolders,
  uploadMissingFavoriteCloudflareImages,
} from './gallery.js';
import { startPicTaggingFolders } from './tagging.js';

function parseGalleryProvider(
  raw: string | undefined,
): { ok: true; provider?: string } | { ok: false } {
  const value = raw?.trim();
  if (!value) return { ok: true };
  const provider = findPicProvider(value);
  if (!provider) return { ok: false };
  return { ok: true, provider: provider.key };
}

export const listGalleryImagesHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const page = parsePositiveInt(c.req.query('page'), 1);
  const pageSize = parsePositiveInt(c.req.query('pageSize'), 30);
  if (Number.isNaN(page) || Number.isNaN(pageSize) || pageSize > 100) {
    return c.json(fail('invalidPagination', ErrorCode.ValidationFailed), 400);
  }
  const seedParam = c.req.query('seed')?.trim();
  const seed = seedParam ? parsePositiveInt(seedParam, 1) : undefined;
  if (seed !== undefined && (Number.isNaN(seed) || seed <= 0 || seed > 2147483647)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const provider = parseGalleryProvider(c.req.query('provider'));
  if (!provider.ok) {
    return c.json(fail('invalidProvider', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(listGalleryImages(page, pageSize, provider.provider, seed)));
};

export const listGalleryAlbumsHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const page = parsePositiveInt(c.req.query('page'), 1);
  const pageSize = parsePositiveInt(c.req.query('pageSize'), 24);
  if (Number.isNaN(page) || Number.isNaN(pageSize) || pageSize > 100) {
    return c.json(fail('invalidPagination', ErrorCode.ValidationFailed), 400);
  }
  const provider = parseGalleryProvider(c.req.query('provider'));
  if (!provider.ok) {
    return c.json(fail('invalidProvider', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(listGalleryAlbums(page, pageSize, provider.provider)));
};

export const listGalleryFavoritesHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const page = parsePositiveInt(c.req.query('page'), 1);
  const pageSize = parsePositiveInt(c.req.query('pageSize'), 30);
  if (Number.isNaN(page) || Number.isNaN(pageSize) || pageSize > 100) {
    return c.json(fail('invalidPagination', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(listGalleryFavorites(page, pageSize)));
};

export const setGalleryFavoriteHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const fileId = record.fileId;
  const favorite = record.favorite;
  if (
    typeof fileId !== 'number' ||
    !Number.isSafeInteger(fileId) ||
    fileId <= 0 ||
    typeof favorite !== 'boolean'
  ) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const result = setGalleryFavorite(fileId, favorite);
  if (!result) {
    return c.json(fail('galleryFileNotFound', ErrorCode.ResourceNotFound), 404);
  }
  return c.json(success(result));
};

export const uploadMissingGalleryFavoritesToCloudflareHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const result = uploadMissingFavoriteCloudflareImages();
  if (!result.ok) {
    return c.json(fail(result.message, ErrorCode.ConfigurationMissing), 400);
  }
  return c.json(success(result.result));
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
  const page = parsePositiveInt(c.req.query('page'), 1);
  const pageSize = parsePositiveInt(c.req.query('pageSize'), 30);
  if (Number.isNaN(page) || Number.isNaN(pageSize) || pageSize > 100) {
    return c.json(fail('invalidPagination', ErrorCode.ValidationFailed), 400);
  }
  const result = getGalleryFolder(provider.key, seriesId, page, pageSize);
  if (!result) {
    return c.json(fail('galleryFolderNotFound', ErrorCode.ResourceNotFound), 404);
  }
  return c.json(success(result));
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
