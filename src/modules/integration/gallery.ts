import { and, count, desc, eq, sql } from 'drizzle-orm';

import { db } from '../../libs/db/index.js';
import { externalFiles } from './schema.js';
import type { CachedPicRow } from './repository.js';
import type { PicCategory } from './types.js';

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

export type GalleryFolderDetail = {
  folder: GalleryFolder;
  images: GalleryImage[];
};

const imageWhere = eq(externalFiles.mediaType, 'image');
const dateExpression = sql<string>`date(coalesce(${externalFiles.publishedAt}, ${externalFiles.createdAt}) / 1000, 'unixepoch')`;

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
        imageCount: 1,
        cover: row,
      });
      continue;
    }
    existing.imageCount += 1;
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
    imageCount: folder.imageCount,
    coverImageId: folder.cover.id,
  }));
}

function rowsForDate(date: string): CachedPicRow[] {
  return db
    .select()
    .from(externalFiles)
    .where(and(imageWhere, sql`${dateExpression} = ${date}`))
    .orderBy(
      externalFiles.source,
      externalFiles.seriesId,
      externalFiles.position,
      externalFiles.id,
    )
    .all();
}

export function listGalleryDates(page: number, pageSize: number): GalleryDatesPage {
  const total =
    db
      .select({ value: sql<number>`count(distinct ${dateExpression})` })
      .from(externalFiles)
      .where(imageWhere)
      .get()?.value ?? 0;

  const dateRows = db
    .select({
      date: dateExpression,
      imageCount: count(),
      seriesCount: sql<number>`count(distinct ${externalFiles.source} || ':' || coalesce(nullif(${externalFiles.seriesId}, ''), 'id:' || ${externalFiles.id}))`,
    })
    .from(externalFiles)
    .where(imageWhere)
    .groupBy(dateExpression)
    .orderBy(desc(dateExpression))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all();

  const items: GalleryDateGroup[] = dateRows.map((row) => {
    const rows = rowsForDate(row.date);
    const folders = groupFolders(rows, row.date);
    const previewImages = [...rows]
      .sort((a, b) => b.id - a.id)
      .slice(0, 12)
      .map(rowToImage);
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

export function listGalleryImagesByDate(
  date: string,
  page: number,
  pageSize: number,
): GalleryDateImagesPage {
  const where = and(imageWhere, sql`${dateExpression} = ${date}`);
  const total = db.select({ value: count() }).from(externalFiles).where(where).get()?.value ?? 0;
  const rows = db
    .select()
    .from(externalFiles)
    .where(where)
    .orderBy(desc(externalFiles.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all();

  return {
    date,
    items: rows.map(rowToImage),
    total,
    page,
    pageSize,
  };
}

export function getGalleryFolder(
  provider: string,
  seriesId: string,
): GalleryFolderDetail | null {
  const rows = db
    .select()
    .from(externalFiles)
    .where(
      and(
        imageWhere,
        eq(externalFiles.source, provider),
        eq(externalFiles.seriesId, seriesId),
      ),
    )
    .orderBy(externalFiles.position, externalFiles.id)
    .all();
  if (!rows.length) return null;
  const date = rowDate(rows[0] as CachedPicRow);
  const folder = groupFolders(rows, date)[0];
  if (!folder) return null;
  return { folder, images: rows.map(rowToImage) };
}

export function getGalleryFileById(id: number): CachedPicRow | undefined {
  return db.select().from(externalFiles).where(eq(externalFiles.id, id)).get();
}
