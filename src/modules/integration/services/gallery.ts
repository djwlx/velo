import { getExternalFileById, trashExternalFileFolders } from '../repositories/external-files.js';
import type { CachedPicRow } from '../repositories/external-files.js';
import {
  getGalleryDateCount,
  getGalleryDateSummaryRows,
  getGalleryFolderCountForDate,
  listGalleryFolderSummaryRowsByDate,
  listGalleryImageRowsByDate,
  listGalleryPreviewRowsByDate,
  listGalleryRowsBySeries,
} from '../repositories/gallery.js';
import type { GalleryFolderSummaryRow } from '../repositories/gallery.js';
import type { PicCategory } from '../types.js';
import { parseTags } from '../utils/tags.js';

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
  publishedAt: Date;
  url: string;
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

export type GalleryDateGroup = {
  date: string;
  imageCount: number;
  seriesCount: number;
  folders: GalleryFolder[];
  previewImages: GalleryImage[];
};

export type GalleryDatesPage = {
  items: GalleryDateGroup[];
  total: number;
  page: number;
  pageSize: number;
};

export type GalleryDateImagesPage = {
  date: string;
  items: GalleryImage[];
  total: number;
  page: number;
  pageSize: number;
};

export type GalleryFoldersPage = {
  date: string;
  items: GalleryFolder[];
  total: number;
  page: number;
  pageSize: number;
};

export type GalleryFolderDetail = {
  folder: GalleryFolder;
  images: GalleryImage[];
};

function categoryOf(value: number | null): PicCategory {
  return value === 2 ? 2 : 1;
}

function rowDate(row: CachedPicRow): string {
  const value = row.publishedAt ?? row.createdAt;
  return new Date(value).toISOString().slice(0, 10);
}

function rowToImage(row: CachedPicRow): GalleryImage {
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
    publishedAt: row.publishedAt ?? row.createdAt,
    url: row.remoteUrl ?? row.localPath ?? '',
  };
}

function folderKey(row: Pick<CachedPicRow, 'source' | 'seriesId' | 'id'>): string {
  return `${row.source}\u0000${row.seriesId || `id:${row.id}`}`;
}

function groupFolders(rows: CachedPicRow[], date: string): GalleryFolder[] {
  type Accumulator = {
    source: string;
    sourceName: string;
    category: PicCategory;
    seriesId: string;
    title: string;
    pageUrl: string;
    tags: Set<string>;
    aiTags: Set<string>;
    imageCount: number;
    cover: CachedPicRow;
  };
  const folders = new Map<string, Accumulator>();
  for (const row of rows) {
    const key = folderKey(row);
    const existing = folders.get(key);
    if (!existing) {
      folders.set(key, {
        source: row.source,
        sourceName: row.sourceName,
        category: categoryOf(row.category),
        seriesId: row.seriesId,
        title: row.title,
        pageUrl: row.seriesUrl,
        tags: new Set(parseTags(row.tags)),
        aiTags: new Set(parseTags(row.aiTags)),
        imageCount: 1,
        cover: row,
      });
      continue;
    }
    existing.imageCount += 1;
    for (const tag of parseTags(row.tags)) existing.tags.add(tag);
    for (const tag of parseTags(row.aiTags)) existing.aiTags.add(tag);
    if (!existing.title && row.title) existing.title = row.title;
    if (!existing.pageUrl && row.seriesUrl) existing.pageUrl = row.seriesUrl;
    if (row.position < existing.cover.position) existing.cover = row;
  }

  return [...folders.values()].map((folder) => ({
    provider: folder.source,
    providerName: folder.sourceName,
    category: folder.category,
    seriesId: folder.seriesId,
    title: folder.title,
    pageUrl: folder.pageUrl,
    date,
    tags: [...folder.tags],
    aiTags: [...folder.aiTags],
    imageCount: folder.imageCount,
    coverImageId: folder.cover.id,
  }));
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

export function listGalleryDates(
  page: number,
  pageSize: number,
  provider?: string,
): GalleryDatesPage {
  const total = getGalleryDateCount(provider);
  const dateRows = getGalleryDateSummaryRows(page, pageSize, provider);
  const items: GalleryDateGroup[] = dateRows.map((row) => {
    const folders = listGalleryFolderSummaryRowsByDate(row.date, 1, 12, provider).map((folder) =>
      folderSummaryToGalleryFolder(folder, row.date),
    );
    const previewImages = listGalleryPreviewRowsByDate(row.date, 12, provider).map(rowToImage);
    return {
      date: row.date,
      imageCount: row.imageCount,
      seriesCount: row.seriesCount,
      folders,
      previewImages,
    };
  });
  return { items, total, page, pageSize };
}

export function listGalleryFoldersByDate(
  date: string,
  page: number,
  pageSize: number,
  provider?: string,
): GalleryFoldersPage {
  const total = getGalleryFolderCountForDate(date, provider);
  const rows = listGalleryFolderSummaryRowsByDate(date, page, pageSize, provider);
  return {
    date,
    items: rows.map((row) => folderSummaryToGalleryFolder(row, date)),
    total,
    page,
    pageSize,
  };
}

export function listGalleryImagesByDate(
  date: string,
  page: number,
  pageSize: number,
  provider?: string,
): GalleryDateImagesPage {
  const { rows, total } = listGalleryImageRowsByDate(date, page, pageSize, provider);
  return {
    date,
    items: rows.map(rowToImage),
    total,
    page,
    pageSize,
  };
}

export function getGalleryFolder(provider: string, seriesId: string): GalleryFolderDetail | null {
  const rows = listGalleryRowsBySeries(provider, seriesId);
  if (!rows.length) return null;
  const date = rowDate(rows[0] as CachedPicRow);
  const folder = groupFolders(rows, date)[0];
  if (!folder) return null;
  return { folder, images: rows.map(rowToImage) };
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
