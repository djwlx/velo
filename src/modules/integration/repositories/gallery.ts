import { and, count, desc, eq, isNull, notInArray, sql } from 'drizzle-orm';

import { db } from '../../../libs/db/index.js';
import { externalFiles } from '../schema.js';
import type { CachedPicRow } from './external-files.js';

const imageWhere = and(eq(externalFiles.mediaType, 'image'), isNull(externalFiles.deletedAt));
const favoriteWhere = and(imageWhere, eq(externalFiles.favorite, true));
const dateExpression = sql<string>`date(coalesce(${externalFiles.publishedAt}, ${externalFiles.createdAt}) / 1000, 'unixepoch')`;
const folderKeyExpression = sql`${externalFiles.source} || ':' || coalesce(nullif(${externalFiles.seriesId}, ''), 'id:' || ${externalFiles.id})`;
const latestDateExpression = sql<string>`max(${dateExpression})`;

function galleryImageWhere(provider?: string, excludedProviderKeys?: ReadonlySet<string>) {
  const conditions = [imageWhere];
  if (provider) conditions.push(eq(externalFiles.source, provider));
  if (excludedProviderKeys?.size) {
    conditions.push(notInArray(externalFiles.source, [...excludedProviderKeys]));
  }
  return and(...conditions);
}

export type GalleryFolderSummaryRow = {
  source: string;
  sourceName: string;
  category: number | null;
  seriesId: string;
  title: string;
  seriesUrl: string;
  tags: string;
  aiTags: string;
  imageCount: number;
  coverImageId: number;
};

export type GalleryAlbumSummaryRow = GalleryFolderSummaryRow & {
  date: string;
};

export function getGalleryImageCount(
  provider?: string,
  excludedProviderKeys?: ReadonlySet<string>,
): number {
  return (
    db
      .select({ value: count() })
      .from(externalFiles)
      .where(galleryImageWhere(provider, excludedProviderKeys))
      .get()?.value ?? 0
  );
}

export function listGalleryRandomImageRows(options: {
  page: number;
  pageSize: number;
  seed: number;
  provider?: string;
  excludedProviderKeys?: ReadonlySet<string>;
}): CachedPicRow[] {
  const randomOrder = sql`((${externalFiles.id} * 1103515245 + ${options.seed}) % 2147483647)`;
  return db
    .select()
    .from(externalFiles)
    .where(galleryImageWhere(options.provider, options.excludedProviderKeys))
    .orderBy(randomOrder, externalFiles.id)
    .limit(options.pageSize)
    .offset((options.page - 1) * options.pageSize)
    .all();
}

export function getGalleryFavoriteCount(): number {
  return db.select({ value: count() }).from(externalFiles).where(favoriteWhere).get()?.value ?? 0;
}

export function listGalleryFavoriteImageRows(page: number, pageSize: number): CachedPicRow[] {
  return db
    .select()
    .from(externalFiles)
    .where(favoriteWhere)
    .orderBy(desc(externalFiles.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all();
}

export function listGalleryFavoriteCloudflareRows(): Array<{
  id: number;
  title: string;
  cloudflareImageUrl: string | null;
}> {
  return db
    .select({
      id: externalFiles.id,
      title: externalFiles.title,
      cloudflareImageUrl: externalFiles.cloudflareImageUrl,
    })
    .from(externalFiles)
    .where(favoriteWhere)
    .all();
}

export function updateGalleryImageFavorite(id: number, favorite: boolean): void {
  db.update(externalFiles)
    .set({ favorite, updatedAt: new Date() })
    .where(and(eq(externalFiles.id, id), imageWhere))
    .run();
}

export function updateGalleryImageCloudflareUrl(id: number, cloudflareImageUrl: string): void {
  db.update(externalFiles)
    .set({ cloudflareImageUrl, updatedAt: new Date() })
    .where(and(eq(externalFiles.id, id), imageWhere))
    .run();
}

export function getGalleryFolderCount(
  provider?: string,
  excludedProviderKeys?: ReadonlySet<string>,
): number {
  return (
    db
      .select({ value: sql<number>`count(distinct ${folderKeyExpression})` })
      .from(externalFiles)
      .where(galleryImageWhere(provider, excludedProviderKeys))
      .get()?.value ?? 0
  );
}

export function listGalleryAlbumSummaryRows(
  page: number,
  pageSize: number,
  provider?: string,
  excludedProviderKeys?: ReadonlySet<string>,
): GalleryAlbumSummaryRow[] {
  return db
    .select({
      source: externalFiles.source,
      sourceName: sql<string>`max(${externalFiles.sourceName})`,
      category: sql<number | null>`max(${externalFiles.category})`,
      seriesId: sql<string>`max(${externalFiles.seriesId})`,
      title: sql<string>`max(${externalFiles.title})`,
      seriesUrl: sql<string>`max(${externalFiles.seriesUrl})`,
      tags: sql<string>`max(${externalFiles.tags})`,
      aiTags: sql<string>`max(${externalFiles.aiTags})`,
      imageCount: count(),
      coverImageId: sql<number>`min(${externalFiles.id})`,
      date: latestDateExpression,
    })
    .from(externalFiles)
    .where(galleryImageWhere(provider, excludedProviderKeys))
    .groupBy(
      externalFiles.source,
      sql`coalesce(nullif(${externalFiles.seriesId}, ''), 'id:' || ${externalFiles.id})`,
    )
    .orderBy(desc(latestDateExpression), externalFiles.source, sql`max(${externalFiles.seriesId})`)
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all();
}

export function getGalleryFolderSummary(
  source: string,
  seriesId: string,
): GalleryAlbumSummaryRow | undefined {
  return db
    .select({
      source: externalFiles.source,
      sourceName: sql<string>`max(${externalFiles.sourceName})`,
      category: sql<number | null>`max(${externalFiles.category})`,
      seriesId: externalFiles.seriesId,
      title: sql<string>`max(${externalFiles.title})`,
      seriesUrl: sql<string>`max(${externalFiles.seriesUrl})`,
      tags: sql<string>`max(${externalFiles.tags})`,
      aiTags: sql<string>`max(${externalFiles.aiTags})`,
      imageCount: count(),
      coverImageId: sql<number>`min(${externalFiles.id})`,
      date: latestDateExpression,
    })
    .from(externalFiles)
    .where(and(imageWhere, eq(externalFiles.source, source), eq(externalFiles.seriesId, seriesId)))
    .groupBy(externalFiles.source, externalFiles.seriesId)
    .get();
}

export function listGalleryRowsBySeriesPage(
  source: string,
  seriesId: string,
  page: number,
  pageSize: number,
): CachedPicRow[] {
  return db
    .select()
    .from(externalFiles)
    .where(and(imageWhere, eq(externalFiles.source, source), eq(externalFiles.seriesId, seriesId)))
    .orderBy(externalFiles.position, externalFiles.id)
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all();
}
