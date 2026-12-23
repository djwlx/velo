import { isCloudflareImageUploadConfigured } from '../../cloudflare-image/services/upload.js';
import { getExternalFileById, trashExternalFileFolders } from '../repositories/external-files.js';
import type { CachedPicRow } from '../repositories/external-files.js';
import {
  getGalleryFavoriteCount,
  getGalleryFolderCount,
  getGalleryFolderSummary,
  getGalleryImageCount,
  listGalleryAlbumSummaryRows,
  listGalleryFavoriteCloudflareRows,
  listGalleryFavoriteImageRows,
  listGalleryRandomImageRows,
  listGalleryRowsBySeriesPage,
  updateGalleryImageFavorite,
} from '../repositories/gallery.js';
import type { GalleryFolderSummaryRow } from '../repositories/gallery.js';
import type { PicCategory } from '../types.js';
import { parseTags } from '../utils/tags.js';
import {
  enqueueFavoriteCloudflareUpload,
  enqueueFavoriteCloudflareUploads,
} from './cloudflare-upload.js';
import { getDisabledPicProviderKeys } from './providers.js';

const MAX_SEED = 2147483647;

export type GalleryImage = {
  id: number;
  provider: string;
  providerName: string;
  category: PicCategory;
  seriesId: string;
  title: string;
  position: number;
  width?: number;
  height?: number;
  favorite: boolean;
  publishedAt: Date;
  url: string;
  remoteUrl?: string;
  cloudflareUrl?: string;
};

export type GalleryFolder = {
  provider: string;
  providerName: string;
  category: PicCategory;
  seriesId: string;
  title: string;
  pageUrl: string;
  date: string;
  tags: string[];
  aiTags: string[];
  imageCount: number;
  coverImageId: number;
};

export type GalleryImagesPage = {
  items: GalleryImage[];
  total: number;
  page: number;
  pageSize: number;
  seed: number;
};

export type GalleryFavoritesPage = {
  items: GalleryImage[];
  total: number;
  page: number;
  pageSize: number;
};

export type GalleryAlbumsPage = {
  items: GalleryFolder[];
  total: number;
  page: number;
  pageSize: number;
};

export type GalleryFolderDetail = {
  folder: GalleryFolder;
  images: GalleryImage[];
  total: number;
  page: number;
  pageSize: number;
};

export type GalleryFavoriteResult = {
  fileId: number;
  favorite: boolean;
  cloudflareUrl?: string;
};

export type GalleryFavoriteCloudflareUploadResult = {
  total: number;
  uploaded: number;
  queued: number;
  active: number;
  skipped: number;
};

function categoryOf(value: number | null): PicCategory {
  return value === 2 ? 2 : 1;
}

function rowToImage(row: CachedPicRow): GalleryImage {
  const remoteUrl = row.remoteUrl?.trim() || undefined;
  const cloudflareUrl = row.cloudflareImageUrl?.trim() || undefined;
  return {
    id: row.id,
    provider: row.source,
    providerName: row.sourceName,
    category: categoryOf(row.category),
    seriesId: row.seriesId,
    title: row.title,
    position: row.position,
    ...(row.width ? { width: row.width } : {}),
    ...(row.height ? { height: row.height } : {}),
    favorite: row.favorite,
    publishedAt: row.publishedAt ?? row.createdAt,
    url: remoteUrl ?? row.localPath ?? '',
    ...(remoteUrl ? { remoteUrl } : {}),
    ...(cloudflareUrl ? { cloudflareUrl } : {}),
  };
}

function folderSummaryToGalleryFolder(row: GalleryFolderSummaryRow, date: string): GalleryFolder {
  return {
    provider: row.source,
    providerName: row.sourceName,
    category: categoryOf(row.category),
    seriesId: row.seriesId,
    title: row.title,
    pageUrl: row.seriesUrl,
    date,
    tags: parseTags(row.tags),
    aiTags: parseTags(row.aiTags),
    imageCount: row.imageCount,
    coverImageId: row.coverImageId,
  };
}

export function normalizeGallerySeed(seed?: number): number {
  if (Number.isInteger(seed) && seed !== undefined && seed > 0 && seed <= MAX_SEED) {
    return seed;
  }
  return Math.floor(Math.random() * MAX_SEED) + 1;
}

export function listGalleryImages(
  page: number,
  pageSize: number,
  provider?: string,
  seed?: number,
): GalleryImagesPage {
  const excludedProviderKeys = getDisabledPicProviderKeys();
  const actualSeed = normalizeGallerySeed(seed);
  const total = getGalleryImageCount(provider, excludedProviderKeys);
  const rows = listGalleryRandomImageRows({
    page,
    pageSize,
    seed: actualSeed,
    ...(provider ? { provider } : {}),
    excludedProviderKeys,
  });
  return {
    items: rows.map(rowToImage),
    total,
    page,
    pageSize,
    seed: actualSeed,
  };
}

export function listGalleryFavorites(page: number, pageSize: number): GalleryFavoritesPage {
  const total = getGalleryFavoriteCount();
  const rows = listGalleryFavoriteImageRows(page, pageSize);
  return {
    items: rows.map(rowToImage),
    total,
    page,
    pageSize,
  };
}

export function setGalleryFavorite(
  fileId: number,
  favorite: boolean,
): GalleryFavoriteResult | null {
  const row = getExternalFileById(fileId);
  if (!row || row.mediaType !== 'image') return null;
  updateGalleryImageFavorite(fileId, favorite);
  const cloudflareUrl = row.cloudflareImageUrl?.trim() || undefined;
  if (favorite && !cloudflareUrl) {
    enqueueFavoriteCloudflareUpload(row);
  }
  return { fileId, favorite, ...(cloudflareUrl ? { cloudflareUrl } : {}) };
}

export function uploadMissingFavoriteCloudflareImages():
  | { ok: true; result: GalleryFavoriteCloudflareUploadResult }
  | { ok: false; message: 'cloudflareImageConfigMissing' } {
  if (!isCloudflareImageUploadConfigured()) {
    return { ok: false, message: 'cloudflareImageConfigMissing' };
  }
  const rows = listGalleryFavoriteCloudflareRows();
  const missing = rows.filter((row) => !row.cloudflareImageUrl?.trim());
  const uploaded = rows.length - missing.length;
  const { queued, active } = enqueueFavoriteCloudflareUploads(missing);
  return {
    ok: true,
    result: {
      total: rows.length,
      uploaded,
      queued,
      active,
      skipped: uploaded + active,
    },
  };
}

export function listGalleryAlbums(
  page: number,
  pageSize: number,
  provider?: string,
): GalleryAlbumsPage {
  const excludedProviderKeys = getDisabledPicProviderKeys();
  const total = getGalleryFolderCount(provider, excludedProviderKeys);
  const rows = listGalleryAlbumSummaryRows(page, pageSize, provider, excludedProviderKeys);
  return {
    items: rows.map((row) => folderSummaryToGalleryFolder(row, row.date)),
    total,
    page,
    pageSize,
  };
}

export function getGalleryFolder(
  provider: string,
  seriesId: string,
  page: number,
  pageSize: number,
): GalleryFolderDetail | null {
  const summary = getGalleryFolderSummary(provider, seriesId);
  if (!summary) return null;
  const rows = listGalleryRowsBySeriesPage(provider, seriesId, page, pageSize);
  return {
    folder: folderSummaryToGalleryFolder(summary, summary.date),
    images: rows.map(rowToImage),
    total: summary.imageCount,
    page,
    pageSize,
  };
}

export function getGalleryFileById(id: number): CachedPicRow | undefined {
  return getExternalFileById(id);
}

export function trashGalleryFolders(folders: Array<{ provider: string; seriesId: string }>): {
  trashedImages: number;
  trashedFolders: number;
} {
  return trashExternalFileFolders(folders);
}
