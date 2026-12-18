import { and, count, desc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import { db } from '../../libs/db/index.js';
import { getConfig, setConfig } from '../config/repository.js';
import { ConfigKey } from '../config/types.js';
import { addDays } from './cache-dates.js';
import { externalFiles } from './schema.js';
import type { PicCategory, PicItem, ProviderPicImage } from './types.js';

export type CachedPicRow = typeof externalFiles.$inferSelect;
export type ExternalCacheRangeRow = {
  source: string;
  startDate: string;
  endDate: string;
};

export type CachedPicSearchItem = {
  id: number;
  provider: string;
  providerName: string;
  category: PicCategory;
  seriesId: string;
  pageUrl: string;
  title: string;
  url: string;
  imageIndex: number;
  width?: number;
  height?: number;
  tags: string[];
  keyword: string;
  publishedAt?: Date;
  createdAt: Date;
};

function parseTags(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function searchableText() {
  return sql`lower(
    ${externalFiles.title} || ' ' ||
    ${externalFiles.tags} || ' ' ||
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
  const conditions: SQL[] = [];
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

function normalizeSeriesImages(pic: PicItem): ProviderPicImage[] {
  const images: ProviderPicImage[] = [];
  const seen = new Set<string>();
  for (const image of pic.images.length ? pic.images : []) {
    if (!image.url || seen.has(image.url)) continue;
    seen.add(image.url);
    images.push(image);
  }
  if (!seen.has(pic.url) && pic.url) {
    images.push({
      url: pic.url,
      ...(pic.width ? { width: pic.width } : {}),
      ...(pic.height ? { height: pic.height } : {}),
    });
  }
  return images;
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
          sourceType: 'provider',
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
            sourceType: sql`excluded."source_type"`,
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

function rowFileUrl(row: CachedPicRow): string {
  return row.remoteUrl ?? row.localPath ?? '';
}

export function cachedRowToPicItem(row: CachedPicRow): PicItem {
  const category: PicCategory = row.category === 2 ? 2 : 1;
  const tags = parseTags(row.tags);
  const url = rowFileUrl(row);
  return {
    id: row.seriesId,
    title: row.title,
    url,
    pageUrl: row.seriesUrl,
    tags,
    ...(row.width ? { width: row.width } : {}),
    ...(row.height ? { height: row.height } : {}),
    images: [
      {
        url,
        ...(row.width ? { width: row.width } : {}),
        ...(row.height ? { height: row.height } : {}),
      },
    ],
    provider: row.source,
    providerName: row.sourceName,
    category,
  };
}

export function cachedRowToSearchItem(row: CachedPicRow): CachedPicSearchItem {
  const category: PicCategory = row.category === 2 ? 2 : 1;
  return {
    id: row.id,
    provider: row.source,
    providerName: row.sourceName,
    category,
    seriesId: row.seriesId,
    pageUrl: row.seriesUrl,
    title: row.title,
    url: rowFileUrl(row),
    imageIndex: row.position,
    ...(row.width ? { width: row.width } : {}),
    ...(row.height ? { height: row.height } : {}),
    tags: parseTags(row.tags),
    keyword: row.keywords,
    ...(row.publishedAt ? { publishedAt: row.publishedAt } : {}),
    createdAt: row.createdAt,
  };
}

type StoredCacheRange = { startDate: string; endDate: string };

function readCacheRanges(): Record<string, StoredCacheRange[]> {
  const raw = getConfig(ConfigKey.picCacheRanges)?.value;
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, StoredCacheRange[]> = {};
    for (const [source, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(value)) continue;
      const ranges: StoredCacheRange[] = [];
      for (const item of value) {
        if (!item || typeof item !== 'object') continue;
        const range = item as Record<string, unknown>;
        if (typeof range.startDate !== 'string' || typeof range.endDate !== 'string') continue;
        ranges.push({ startDate: range.startDate, endDate: range.endDate });
      }
      ranges.sort((a, b) => a.startDate.localeCompare(b.startDate));
      if (ranges.length) result[source] = ranges;
    }
    return result;
  } catch {
    return {};
  }
}

function writeCacheRanges(ranges: Record<string, StoredCacheRange[]>): void {
  setConfig(ConfigKey.picCacheRanges, JSON.stringify(ranges));
}

export function isCacheDayCovered(source: string, date: string): boolean {
  const ranges = readCacheRanges()[source] ?? [];
  return ranges.some((range) => range.startDate <= date && range.endDate >= date);
}

export function addCacheCoveredDay(source: string, date: string): void {
  const allRanges = readCacheRanges();
  const existing = allRanges[source] ?? [];
  const sorted = [...existing, { startDate: date, endDate: date }].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  );
  const merged: StoredCacheRange[] = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (!last) {
      merged.push({ ...range });
      continue;
    }
    if (range.startDate <= addDays(last.endDate, 1)) {
      if (range.endDate > last.endDate) last.endDate = range.endDate;
      continue;
    }
    merged.push({ ...range });
  }
  allRanges[source] = merged;
  writeCacheRanges(allRanges);
}

export function listAllCacheRanges(): ExternalCacheRangeRow[] {
  return Object.entries(readCacheRanges())
    .flatMap(([source, ranges]) => ranges.map((range) => ({ source, ...range })))
    .sort(
      (a, b) =>
        a.source.localeCompare(b.source) || a.startDate.localeCompare(b.startDate),
    );
}

export function getExternalFileCounts(): Array<{
  source: string;
  cachedCount: number;
  localCount: number;
}> {
  const totalRows = db
    .select({ source: externalFiles.source, value: count() })
    .from(externalFiles)
    .groupBy(externalFiles.source)
    .all();
  const localRows = db
    .select({ source: externalFiles.source, value: count() })
    .from(externalFiles)
    .where(and(isNotNull(externalFiles.localPath), ne(externalFiles.localPath, '')))
    .groupBy(externalFiles.source)
    .all();
  const localMap = new Map(localRows.map((row) => [row.source, row.value]));
  return totalRows.map((row) => ({
    source: row.source,
    cachedCount: row.value,
    localCount: localMap.get(row.source) ?? 0,
  }));
}
