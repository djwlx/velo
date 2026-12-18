import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';

import { db } from '../../../libs/db/index.js';
import { externalFiles } from '../schema.js';
import type { CachedPicRow } from './external-files.js';

const imageWhere = and(eq(externalFiles.mediaType, 'image'), isNull(externalFiles.deletedAt));
const dateExpression = sql<string>`date(coalesce(${externalFiles.publishedAt}, ${externalFiles.createdAt}) / 1000, 'unixepoch')`;
const folderKeyExpression = sql`${externalFiles.source} || ':' || coalesce(nullif(${externalFiles.seriesId}, ''), 'id:' || ${externalFiles.id})`;

function galleryImageWhere(provider?: string) {
  if (!provider) return imageWhere;
  return and(imageWhere, eq(externalFiles.source, provider));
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

export function getGalleryDateCount(provider?: string): number {
  return (
    db
      .select({ value: sql<number>`count(distinct ${dateExpression})` })
      .from(externalFiles)
      .where(galleryImageWhere(provider))
      .get()?.value ?? 0
  );
}

export function getGalleryDateSummaryRows(
  page: number,
  pageSize: number,
  provider?: string,
): Array<{ date: string; imageCount: number; seriesCount: number }> {
  return db
    .select({
      date: dateExpression,
      imageCount: count(),
      seriesCount: sql<number>`count(distinct ${folderKeyExpression})`,
    })
    .from(externalFiles)
    .where(galleryImageWhere(provider))
    .groupBy(dateExpression)
    .orderBy(desc(dateExpression))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all();
}

export function listGalleryPreviewRowsByDate(
  date: string,
  limit: number,
  provider?: string,
): CachedPicRow[] {
  return db
    .select()
    .from(externalFiles)
    .where(and(galleryImageWhere(provider), sql`${dateExpression} = ${date}`))
    .orderBy(desc(externalFiles.id))
    .limit(limit)
    .all();
}

export function getGalleryFolderCountForDate(date: string, provider?: string): number {
  return (
    db
      .select({ value: sql<number>`count(distinct ${folderKeyExpression})` })
      .from(externalFiles)
      .where(and(galleryImageWhere(provider), sql`${dateExpression} = ${date}`))
      .get()?.value ?? 0
  );
}

export function listGalleryFolderSummaryRowsByDate(
  date: string,
  page: number,
  pageSize: number,
  provider?: string,
): GalleryFolderSummaryRow[] {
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
    })
    .from(externalFiles)
    .where(and(galleryImageWhere(provider), sql`${dateExpression} = ${date}`))
    .groupBy(
      externalFiles.source,
      sql`coalesce(nullif(${externalFiles.seriesId}, ''), 'id:' || ${externalFiles.id})`,
    )
    .orderBy(externalFiles.source, sql`max(${externalFiles.seriesId})`)
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all();
}

export function listGalleryImageRowsByDate(
  date: string,
  page: number,
  pageSize: number,
  provider?: string,
): { rows: CachedPicRow[]; total: number } {
  const where = and(galleryImageWhere(provider), sql`${dateExpression} = ${date}`);
  const total = db.select({ value: count() }).from(externalFiles).where(where).get()?.value ?? 0;
  const rows = db
    .select()
    .from(externalFiles)
    .where(where)
    .orderBy(desc(externalFiles.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all();
  return { rows, total };
}

export function listGalleryRowsBySeries(source: string, seriesId: string): CachedPicRow[] {
  return db
    .select()
    .from(externalFiles)
    .where(and(imageWhere, eq(externalFiles.source, source), eq(externalFiles.seriesId, seriesId)))
    .orderBy(externalFiles.position, externalFiles.id)
    .all();
}
