import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import { db, getRunChanges } from '../../../libs/db/index.js';
import { manga } from '../schema.js';
import type { MangaRow } from '../schema.js';

export type MangaLibrarySeriesSummaryRow = {
  localSeriesId: string;
  provider: string;
  providerName: string;
  seriesId: string;
  seriesTitle: string;
  seriesUrl: string;
  seriesCoverUrl: string | null;
  description: string;
  tags: string;
  localCoverPath: string | null;
  chapterCount: number;
  downloadedCount: number;
  failedCount: number;
  lastError: string;
  updatedAt: number;
};

export type MangaLibrarySeriesSourceRow = {
  localSeriesId: string;
  provider: string;
  providerName: string;
  seriesId: string;
  title: string;
};

export type MangaLibrarySeriesQuery = {
  keyword?: string;
  page: number;
  pageSize: number;
};

function serializeMetadata(metadata: unknown): string {
  return JSON.stringify(metadata ?? {});
}

function keywordCondition(keyword: string | undefined): SQL | undefined {
  const term = keyword?.trim().toLowerCase();
  if (!term) return undefined;
  return sql`instr(lower(
    ${manga.seriesTitle} || ' ' ||
    ${manga.description} || ' ' ||
    ${manga.tags} || ' ' ||
    ${manga.providerName} || ' ' ||
    ${manga.provider} || ' ' ||
    ${manga.seriesId}
  ), ${term}) > 0`;
}

export function listMangaLibrarySeries(query: MangaLibrarySeriesQuery): {
  rows: MangaLibrarySeriesSummaryRow[];
  total: number;
} {
  const where = keywordCondition(query.keyword);
  const rows = db
    .select({
      localSeriesId: manga.localSeriesId,
      provider: sql<string>`max(${manga.provider})`,
      providerName: sql<string>`max(${manga.providerName})`,
      seriesId: sql<string>`max(${manga.seriesId})`,
      seriesTitle: sql<string>`max(${manga.seriesTitle})`,
      seriesUrl: sql<string>`max(${manga.seriesUrl})`,
      seriesCoverUrl: sql<string | null>`max(${manga.seriesCoverUrl})`,
      description: sql<string>`max(${manga.description})`,
      tags: sql<string>`max(${manga.tags})`,
      localCoverPath: sql<string | null>`max(${manga.localCoverPath})`,
      chapterCount: count(),
      downloadedCount: sql<number>`sum(case when ${manga.downloadStatus} = 'done' then 1 else 0 end)`,
      failedCount: sql<number>`sum(case when ${manga.downloadStatus} = 'failed' then 1 else 0 end)`,
      lastError: sql<string>`max(case when ${manga.downloadStatus} = 'failed' then ${manga.downloadError} else '' end)`,
      updatedAt: sql<number>`max(${manga.updatedAt})`,
    })
    .from(manga)
    .where(where)
    .groupBy(manga.localSeriesId)
    .orderBy(desc(sql`max(${manga.updatedAt})`))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)
    .all();

  const totalRow = db
    .select({
      value: sql<number>`count(distinct ${manga.localSeriesId})`,
    })
    .from(manga)
    .where(where)
    .get();

  return { rows, total: totalRow?.value ?? 0 };
}

export function listMangaSeriesSources(
  localSeriesIds: readonly string[],
): MangaLibrarySeriesSourceRow[] {
  if (!localSeriesIds.length) return [];
  return db
    .select({
      localSeriesId: manga.localSeriesId,
      provider: manga.provider,
      providerName: sql<string>`max(${manga.providerName})`,
      seriesId: manga.seriesId,
      title: sql<string>`coalesce(max(nullif(${manga.seriesTitle}, '')), ${manga.seriesId})`,
    })
    .from(manga)
    .where(inArray(manga.localSeriesId, [...localSeriesIds]))
    .groupBy(manga.localSeriesId, manga.provider, manga.seriesId)
    .orderBy(asc(manga.localSeriesId), asc(manga.provider), asc(manga.seriesId))
    .all();
}

export type MangaLibraryUpdateSourceRow = {
  localSeriesId: string;
  provider: string;
  seriesId: string;
  title: string;
};

export function listMangaLibraryUpdateSources(
  localSeriesId?: string,
): MangaLibraryUpdateSourceRow[] {
  return db
    .select({
      localSeriesId: manga.localSeriesId,
      provider: manga.provider,
      seriesId: manga.seriesId,
      title: sql<string>`coalesce(max(nullif(${manga.seriesTitle}, '')), ${manga.seriesId})`,
    })
    .from(manga)
    .where(localSeriesId ? eq(manga.localSeriesId, localSeriesId) : undefined)
    .groupBy(manga.localSeriesId, manga.provider, manga.seriesId)
    .orderBy(asc(manga.localSeriesId), asc(manga.provider), asc(manga.seriesId))
    .all();
}

export function listMangaRowsByLocalSeries(localSeriesId: string): MangaRow[] {
  return db
    .select()
    .from(manga)
    .where(eq(manga.localSeriesId, localSeriesId))
    .orderBy(asc(manga.chapterIndex), asc(manga.id))
    .all();
}

export function listMangaRowsByLocalSeriesSource(
  localSeriesId: string,
  provider: string,
  seriesId: string,
): MangaRow[] {
  return db
    .select()
    .from(manga)
    .where(
      and(
        eq(manga.localSeriesId, localSeriesId),
        eq(manga.provider, provider),
        eq(manga.seriesId, seriesId),
      ),
    )
    .orderBy(asc(manga.chapterIndex), asc(manga.id))
    .all();
}

export function listMangaRowsBySource(provider: string, seriesId: string): MangaRow[] {
  return db
    .select()
    .from(manga)
    .where(and(eq(manga.provider, provider), eq(manga.seriesId, seriesId)))
    .orderBy(asc(manga.localSeriesId), asc(manga.chapterIndex), asc(manga.id))
    .all();
}

export function resolveMangaLibraryLocalSeriesId(
  provider: string,
  seriesId: string,
): string | undefined {
  const row = db
    .select({ localSeriesId: manga.localSeriesId })
    .from(manga)
    .where(and(eq(manga.provider, provider), eq(manga.seriesId, seriesId)))
    .limit(1)
    .get();
  return row?.localSeriesId || undefined;
}

export function getMangaRowById(id: number): MangaRow | undefined {
  return db.select().from(manga).where(eq(manga.id, id)).get();
}

export function listMangaLocalPathRows(): Array<{
  localPath: string | null;
  localCoverPath: string | null;
}> {
  return db
    .select({
      localPath: manga.localPath,
      localCoverPath: manga.localCoverPath,
    })
    .from(manga)
    .all();
}

export function deleteMangaRowById(id: number): number {
  return getRunChanges(db.delete(manga).where(eq(manga.id, id)).run());
}

export function deleteMangaSeriesRows(localSeriesId: string): number {
  return getRunChanges(db.delete(manga).where(eq(manga.localSeriesId, localSeriesId)).run());
}

export type UpsertMangaSeriesChapterInput = {
  localSeriesId: string;
  provider: string;
  providerName: string;
  seriesId: string;
  seriesTitle: string;
  seriesUrl: string;
  seriesCoverUrl?: string;
  description: string;
  tags: string[];
  metadata: unknown;
  chapterId: string;
  chapterTitle: string;
  chapterIndex: number;
  pageCount?: number;
  quality: string;
  localPath: string;
  localCoverPath: string;
};

export function upsertMangaSeriesChapters(inputs: UpsertMangaSeriesChapterInput[]): MangaRow[] {
  if (!inputs.length) return [];
  const now = new Date();
  const savedIds: number[] = [];
  db.transaction((tx) => {
    for (const input of inputs) {
      const existing = tx
        .select()
        .from(manga)
        .where(
          and(
            eq(manga.provider, input.provider),
            eq(manga.seriesId, input.seriesId),
            eq(manga.chapterId, input.chapterId),
          ),
        )
        .get();
      const shared = {
        providerName: input.providerName,
        seriesTitle: input.seriesTitle,
        seriesUrl: input.seriesUrl,
        seriesCoverUrl: input.seriesCoverUrl ?? null,
        description: input.description,
        tags: JSON.stringify(input.tags),
        metadata: serializeMetadata(input.metadata),
        ...(input.pageCount !== undefined ? { pageCount: input.pageCount } : {}),
      };
      if (existing) {
        const keepDownloaded =
          existing.downloadStatus === 'done' && existing.quality === input.quality;
        tx.update(manga)
          .set({
            ...shared,
            localSeriesId: input.localSeriesId,
            chapterTitle: existing.chapterTitle || input.chapterTitle,
            chapterIndex: existing.chapterIndex,
            quality: input.quality,
            localPath: existing.localPath ?? input.localPath,
            localCoverPath: existing.localCoverPath ?? input.localCoverPath,
            downloadStatus: keepDownloaded ? 'done' : 'none',
            downloadError: keepDownloaded ? existing.downloadError : '',
            fileSize: keepDownloaded ? existing.fileSize : null,
            sha256: keepDownloaded ? existing.sha256 : null,
            downloadedAt: keepDownloaded ? existing.downloadedAt : null,
            updatedAt: now,
          })
          .where(eq(manga.id, existing.id))
          .run();
        savedIds.push(existing.id);
      } else {
        tx.insert(manga)
          .values({
            ...shared,
            localSeriesId: input.localSeriesId,
            provider: input.provider,
            seriesId: input.seriesId,
            chapterId: input.chapterId,
            chapterTitle: input.chapterTitle,
            chapterIndex: input.chapterIndex,
            quality: input.quality,
            localPath: input.localPath,
            localCoverPath: input.localCoverPath,
            downloadStatus: 'none',
            downloadError: '',
            createdAt: now,
            updatedAt: now,
          })
          .run();
        const inserted = tx
          .select({ id: manga.id })
          .from(manga)
          .where(
            and(
              eq(manga.provider, input.provider),
              eq(manga.seriesId, input.seriesId),
              eq(manga.chapterId, input.chapterId),
            ),
          )
          .get();
        if (inserted) savedIds.push(inserted.id);
      }
    }
  });
  return savedIds.map((id) => getMangaRowById(id)).filter((row): row is MangaRow => Boolean(row));
}

export function updateMangaChapterState(
  id: number,
  values: {
    localSeriesId?: string;
    chapterTitle?: string;
    chapterIndex?: number;
    downloadStatus?: string;
    downloadError?: string;
    localPath?: string | null;
    localCoverPath?: string | null;
    pageCount?: number | null;
    fileSize?: number | null;
    sha256?: string | null;
    downloadedAt?: Date | null;
  },
): void {
  db.update(manga)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(manga.id, id))
    .run();
}

export function updateMangaSeriesMetadata(
  localSeriesId: string,
  values: {
    seriesTitle?: string;
    seriesUrl?: string;
    seriesCoverUrl?: string | null;
    description?: string;
    tags?: string[];
    metadata?: unknown;
  },
): number {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (values.seriesTitle !== undefined) patch.seriesTitle = values.seriesTitle;
  if (values.seriesUrl !== undefined) patch.seriesUrl = values.seriesUrl;
  if (values.seriesCoverUrl !== undefined) patch.seriesCoverUrl = values.seriesCoverUrl;
  if (values.description !== undefined) patch.description = values.description;
  if (values.tags !== undefined) patch.tags = JSON.stringify(values.tags);
  if (values.metadata !== undefined) patch.metadata = serializeMetadata(values.metadata);
  const result = db.update(manga).set(patch).where(eq(manga.localSeriesId, localSeriesId)).run();
  return getRunChanges(result);
}

export function updateMangaChapterOrder(
  localSeriesId: string,
  chapterIds: readonly number[],
): void {
  const now = new Date();
  db.transaction((tx) => {
    chapterIds.forEach((id, index) => {
      tx.update(manga)
        .set({ chapterIndex: index + 1, updatedAt: now })
        .where(and(eq(manga.id, id), eq(manga.localSeriesId, localSeriesId)))
        .run();
    });
  });
}
