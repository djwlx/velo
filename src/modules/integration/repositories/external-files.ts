import { and, count, desc, eq, gte, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import { db, getRunChanges } from '../../../libs/db/index.js';
import { externalFiles } from '../schema.js';
import type { PicCategory, PicItem } from '../types.js';
import { normalizeSeriesImages } from '../utils/series.js';

export type CachedPicRow = typeof externalFiles.$inferSelect;

function searchableText() {
  return sql`lower(
    ${externalFiles.title} || ' ' ||
    ${externalFiles.tags} || ' ' ||
    ${externalFiles.aiTags} || ' ' ||
    ${externalFiles.keywords} || ' ' ||
    ${externalFiles.source} || ' ' ||
    ${externalFiles.sourceName} || ' ' ||
    ${externalFiles.seriesId} || ' ' ||
    ${externalFiles.seriesUrl} || ' ' ||
    coalesce(${externalFiles.remoteUrl}, '') || ' ' ||
    coalesce(${externalFiles.localPath}, '')
  )`;
}

function keywordCondition(keyword: string | undefined): SQL | undefined {
  const term = keyword?.trim().toLowerCase();
  if (!term) return undefined;
  return sql`instr(${searchableText()}, ${term}) > 0`;
}

function cachedWhere(options: {
  provider?: string;
  providerKeys?: readonly string[];
  category?: PicCategory;
  keyword?: string;
}): SQL | undefined {
  const conditions: SQL[] = [isNull(externalFiles.deletedAt)];
  if (options.provider) conditions.push(eq(externalFiles.source, options.provider));
  if (options.providerKeys !== undefined) {
    if (!options.providerKeys.length) return sql`1 = 0`;
    conditions.push(inArray(externalFiles.source, [...options.providerKeys]));
  }
  if (options.category !== undefined) conditions.push(eq(externalFiles.category, options.category));
  const keyword = keywordCondition(options.keyword);
  if (keyword) conditions.push(keyword);
  return conditions.length ? and(...conditions) : undefined;
}

export function savePicSeries(pic: PicItem, keyword = ''): number {
  const images = normalizeSeriesImages(pic);
  if (!images.length) return 0;

  const now = new Date();
  const normalizedKeyword = keyword.trim();
  const tags = JSON.stringify([...new Set(pic.tags.filter(Boolean))]);

  return db.transaction((tx) => {
    for (const [index, image] of images.entries()) {
      const width = image.width ?? pic.width ?? null;
      const height = image.height ?? pic.height ?? null;
      tx.insert(externalFiles)
        .values({
          source: pic.provider,
          sourceName: pic.providerName,
          mediaType: 'image',
          category: pic.category,
          seriesId: pic.id,
          seriesUrl: pic.pageUrl,
          position: index,
          title: pic.title,
          publishedAt: pic.publishedAt ?? null,
          tags,
          keywords: normalizedKeyword,
          remoteUrl: image.url,
          width,
          height,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: externalFiles.remoteUrl,
          set: {
            source: sql`excluded."source"`,
            sourceName: sql`excluded."source_name"`,
            mediaType: sql`excluded."media_type"`,
            category: sql`excluded."category"`,
            seriesId: sql`excluded."series_id"`,
            seriesUrl: sql`excluded."series_url"`,
            position: sql`excluded."position"`,
            title: sql`excluded."title"`,
            publishedAt: sql`coalesce(excluded."published_at", "published_at")`,
            width: sql`coalesce(excluded."width", "width")`,
            height: sql`coalesce(excluded."height", "height")`,
            tags: sql`excluded."tags"`,
            keywords: sql`case
              when excluded."keywords" = '' then "keywords"
              when "keywords" = '' then excluded."keywords"
              when instr(lower("keywords"), lower(excluded."keywords")) > 0 then "keywords"
              else "keywords" || ' ' || excluded."keywords"
            end`,
            updatedAt: sql`excluded."updated_at"`,
          },
        })
        .run();
    }
    return images.length;
  });
}

export function findRandomCachedPic(options: {
  provider?: string;
  providerKeys?: readonly string[];
  category?: PicCategory;
  keyword?: string;
}): CachedPicRow | undefined {
  const where = cachedWhere(options);
  return db
    .select()
    .from(externalFiles)
    .where(where)
    .orderBy(sql`random()`)
    .limit(1)
    .get();
}

export function listCachedPics(options: {
  provider?: string;
  category?: PicCategory;
  keyword?: string;
  page: number;
  pageSize: number;
}): { rows: CachedPicRow[]; total: number } {
  const where = cachedWhere(options);
  const rows = db
    .select()
    .from(externalFiles)
    .where(where)
    .orderBy(desc(externalFiles.id))
    .limit(options.pageSize)
    .offset((options.page - 1) * options.pageSize)
    .all();
  const total = db.select({ value: count() }).from(externalFiles).where(where).get()?.value ?? 0;
  return { rows, total };
}

export function getExternalFileCounts(): Array<{
  source: string;
  seriesCount: number;
  itemCount: number;
  localCount: number;
  taggedCount: number;
}> {
  const itemRows = db
    .select({ source: externalFiles.source, value: count() })
    .from(externalFiles)
    .where(isNull(externalFiles.deletedAt))
    .groupBy(externalFiles.source)
    .all();
  const seriesRows = db
    .select({
      source: externalFiles.source,
      value: sql<number>`count(distinct case when ${externalFiles.seriesId} != '' then ${externalFiles.seriesId} else 'id:' || ${externalFiles.id} end)`,
    })
    .from(externalFiles)
    .where(isNull(externalFiles.deletedAt))
    .groupBy(externalFiles.source)
    .all();
  const localRows = db
    .select({ source: externalFiles.source, value: count() })
    .from(externalFiles)
    .where(
      and(
        isNull(externalFiles.deletedAt),
        isNotNull(externalFiles.localPath),
        ne(externalFiles.localPath, ''),
      ),
    )
    .groupBy(externalFiles.source)
    .all();
  const taggedRows = db
    .select({ source: externalFiles.source, value: count() })
    .from(externalFiles)
    .where(and(isNull(externalFiles.deletedAt), ne(externalFiles.aiTags, '[]')))
    .groupBy(externalFiles.source)
    .all();
  const seriesMap = new Map(seriesRows.map((row) => [row.source, row.value]));
  const localMap = new Map(localRows.map((row) => [row.source, row.value]));
  const taggedMap = new Map(taggedRows.map((row) => [row.source, row.value]));
  return itemRows.map((row) => ({
    source: row.source,
    seriesCount: seriesMap.get(row.source) ?? 0,
    itemCount: row.value,
    localCount: localMap.get(row.source) ?? 0,
    taggedCount: taggedMap.get(row.source) ?? 0,
  }));
}

export function listExternalFileRowsBySeries(source: string, seriesId: string): CachedPicRow[] {
  return db
    .select()
    .from(externalFiles)
    .where(
      and(
        eq(externalFiles.source, source),
        eq(externalFiles.seriesId, seriesId),
        isNull(externalFiles.deletedAt),
      ),
    )
    .orderBy(externalFiles.position, externalFiles.id)
    .all();
}

export function updateExternalFileLocalState(
  id: number,
  values: {
    downloadStatus: string;
    localPath?: string | null;
    downloadError?: string;
    mimeType?: string;
    fileSize?: number | null;
    sha256?: string | null;
    downloadedAt?: Date | null;
  },
): void {
  db.update(externalFiles)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(externalFiles.id, id))
    .run();
}

export function getExternalFileById(id: number): CachedPicRow | undefined {
  return db
    .select()
    .from(externalFiles)
    .where(and(eq(externalFiles.id, id), isNull(externalFiles.deletedAt)))
    .get();
}

export function updateExternalFileAiTagsBySeries(
  source: string,
  seriesId: string,
  aiTags: string[],
): number {
  const result = db
    .update(externalFiles)
    .set({ aiTags: JSON.stringify(aiTags), updatedAt: new Date() })
    .where(
      and(
        eq(externalFiles.source, source),
        eq(externalFiles.seriesId, seriesId),
        isNull(externalFiles.deletedAt),
      ),
    )
    .run();
  return getRunChanges(result);
}

export function updateExternalFileAiTagsById(id: number, aiTags: string[]): number {
  const result = db
    .update(externalFiles)
    .set({ aiTags: JSON.stringify(aiTags), updatedAt: new Date() })
    .where(and(eq(externalFiles.id, id), isNull(externalFiles.deletedAt)))
    .run();
  return getRunChanges(result);
}

export function trashExternalFileFolders(folders: Array<{ provider: string; seriesId: string }>): {
  trashedImages: number;
  trashedFolders: number;
} {
  const now = new Date();
  let trashedImages = 0;
  let trashedFolders = 0;
  db.transaction((tx) => {
    for (const folder of folders) {
      const result = tx
        .update(externalFiles)
        .set({ deletedAt: now, updatedAt: now })
        .where(
          and(
            eq(externalFiles.source, folder.provider),
            eq(externalFiles.seriesId, folder.seriesId),
            isNull(externalFiles.deletedAt),
          ),
        )
        .run();
      const changes = getRunChanges(result);
      if (changes > 0) {
        trashedFolders += 1;
        trashedImages += changes;
      }
    }
  });
  return { trashedImages, trashedFolders };
}

export function listExistingSeriesIds(source: string, seriesIds: string[]): string[] {
  const uniqueIds = [...new Set(seriesIds.filter(Boolean))];
  if (!uniqueIds.length) return [];
  return db
    .select({ seriesId: externalFiles.seriesId })
    .from(externalFiles)
    .where(
      and(eq(externalFiles.source, source), inArray(externalFiles.seriesId, uniqueIds)),
    )
    .groupBy(externalFiles.seriesId)
    .all()
    .map((row) => row.seriesId);
}

export function listExternalFileRowsCreatedSince(
  providerKeys: readonly string[],
  since: Date,
): CachedPicRow[] {
  if (!providerKeys.length) return [];
  return db
    .select()
    .from(externalFiles)
    .where(
      and(
        isNull(externalFiles.deletedAt),
        inArray(externalFiles.source, [...providerKeys]),
        gte(externalFiles.createdAt, since),
      ),
    )
    .orderBy(externalFiles.id)
    .all();
}

export function deleteExternalFilesForCleanup(
  options: { mode: 'all' } | { mode: 'keepRecentDays'; cutoffDate: string },
  provider?: string,
): { deletedCount: number; localPaths: string[] } {
  const conditions: SQL[] = [];
  if (provider) conditions.push(eq(externalFiles.source, provider));
  if (options.mode === 'keepRecentDays') {
    conditions.push(
      sql`date(coalesce(${externalFiles.publishedAt}, ${externalFiles.createdAt}) / 1000, 'unixepoch') < ${options.cutoffDate}`,
    );
  }
  const where = conditions.length ? and(...conditions) : undefined;
  const localWhere = and(
    isNotNull(externalFiles.localPath),
    ne(externalFiles.localPath, ''),
    ...conditions,
  );
  const localPaths = db
    .select({ localPath: externalFiles.localPath })
    .from(externalFiles)
    .where(localWhere)
    .all()
    .map((row) => row.localPath)
    .filter((value): value is string => Boolean(value));
  const result = where
    ? db.delete(externalFiles).where(where).run()
    : db.delete(externalFiles).run();
  return { deletedCount: getRunChanges(result), localPaths };
}
