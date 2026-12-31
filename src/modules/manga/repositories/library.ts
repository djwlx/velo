import { and, asc, count, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import { db, getRunChanges } from '../../../libs/db/index.js';
import { manga, mangaSeries } from '../schema.js';
import type { MangaRow, MangaSeriesRow } from '../schema.js';

export type MangaDownloadedChapter = {
  id: string;
  title: string;
  index: number;
};

export type MangaLibrarySeriesFilter = 'pendingUpdate' | 'organized' | 'unorganized';

export type MangaLibrarySeriesQuery = {
  keyword?: string;
  filter?: MangaLibrarySeriesFilter;
  page: number;
  pageSize: number;
};

export type MangaLibrarySeriesListRow = MangaSeriesRow & {
  chapterCount: number;
  localChapterCount: number;
  downloadedCount: number;
  failedCount: number;
  lastError: string;
};

export type MangaLibraryUpdateSourceRow = {
  localSeriesId: string;
  provider: string;
  seriesId: string;
  title: string;
};

function serializeMetadata(metadata: unknown): string {
  return JSON.stringify(metadata ?? {});
}

export function parseMangaDownloadedChapters(raw: string): MangaDownloadedChapter[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const chapters: MangaDownloadedChapter[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const record = item as Record<string, unknown>;
      if (typeof record.id !== 'string' || !record.id.trim()) continue;
      if (seen.has(record.id)) continue;
      seen.add(record.id);
      const index =
        typeof record.index === 'number' && Number.isFinite(record.index)
          ? record.index
          : chapters.length + 1;
      chapters.push({
        id: record.id,
        title: typeof record.title === 'string' ? record.title : '',
        index,
      });
    }
    return chapters;
  } catch {
    return [];
  }
}

function seriesKeywordCondition(keyword: string | undefined): SQL | undefined {
  const term = keyword?.trim().toLowerCase();
  if (!term) return undefined;
  return sql`instr(lower(
    ${mangaSeries.seriesTitle} || ' ' ||
    ${mangaSeries.description} || ' ' ||
    ${mangaSeries.tags} || ' ' ||
    ${mangaSeries.linkProviderName} || ' ' ||
    ${mangaSeries.linkProvider} || ' ' ||
    ${mangaSeries.linkSeriesId}
  ), ${term}) > 0`;
}

function seriesFilterConditions(filter: MangaLibrarySeriesFilter | undefined): SQL[] {
  if (!filter) return [];
  if (filter === 'pendingUpdate') return [eq(mangaSeries.updatePending, true)];
  if (filter === 'organized') return [eq(mangaSeries.organized, true)];
  return [eq(mangaSeries.organized, false)];
}

export function listMangaSeries(query: MangaLibrarySeriesQuery): {
  rows: MangaLibrarySeriesListRow[];
  total: number;
} {
  const conditions: SQL[] = [
    isNotNull(mangaSeries.linkProvider),
    isNotNull(mangaSeries.linkSeriesId),
    sql`NOT EXISTS (SELECT 1 FROM ${manga} WHERE ${manga.localSeriesId} = ${mangaSeries.localSeriesId} AND (${manga.origin} = 'local' OR ${manga.provider} = 'local'))`,
    ...seriesFilterConditions(query.filter),
  ];
  const keyword = seriesKeywordCondition(query.keyword);
  if (keyword) conditions.push(keyword);
  const where = conditions.length ? and(...conditions) : undefined;

  const rows = db
    .select()
    .from(mangaSeries)
    .where(where)
    .orderBy(desc(mangaSeries.updatedAt), desc(mangaSeries.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)
    .all();

  const totalRow = db.select({ value: count() }).from(mangaSeries).where(where).get();

  const ids = rows.map((row) => row.localSeriesId);
  const countRows = ids.length
    ? db
        .select({
          localSeriesId: manga.localSeriesId,
          chapterCount: count(),
          localChapterCount: sql<number>`sum(case when ${manga.origin} = 'local' then 1 else 0 end)`,
          downloadedCount: sql<number>`sum(case when ${manga.downloadStatus} = 'done' then 1 else 0 end)`,
          failedCount: sql<number>`sum(case when ${manga.downloadStatus} = 'failed' then 1 else 0 end)`,
          lastError: sql<string>`coalesce(max(case when ${manga.downloadStatus} = 'failed' then ${manga.downloadError} else '' end), '')`,
        })
        .from(manga)
        .where(inArray(manga.localSeriesId, ids))
        .groupBy(manga.localSeriesId)
        .all()
    : [];
  const countsBySeries = new Map(countRows.map((row) => [row.localSeriesId, row]));

  return {
    rows: rows.map((row) => {
      const entry = countsBySeries.get(row.localSeriesId);
      return {
        ...row,
        chapterCount: Number(entry?.chapterCount ?? 0),
        localChapterCount: Number(entry?.localChapterCount ?? 0),
        downloadedCount: Number(entry?.downloadedCount ?? 0),
        failedCount: Number(entry?.failedCount ?? 0),
        lastError: entry?.lastError ?? '',
      };
    }),
    total: totalRow?.value ?? 0,
  };
}

export function getMangaSeriesByLocalSeriesId(localSeriesId: string): MangaSeriesRow | undefined {
  return db.select().from(mangaSeries).where(eq(mangaSeries.localSeriesId, localSeriesId)).get();
}

export function getMangaSeriesByLink(
  provider: string,
  providerSeriesId: string,
): MangaSeriesRow | undefined {
  return db
    .select()
    .from(mangaSeries)
    .where(
      and(eq(mangaSeries.linkProvider, provider), eq(mangaSeries.linkSeriesId, providerSeriesId)),
    )
    .get();
}

export function listMangaSeriesLinks(localSeriesId?: string): MangaLibraryUpdateSourceRow[] {
  const conditions: SQL[] = [
    isNotNull(mangaSeries.linkProvider),
    isNotNull(mangaSeries.linkSeriesId),
    sql`NOT EXISTS (SELECT 1 FROM ${manga} WHERE ${manga.localSeriesId} = ${mangaSeries.localSeriesId} AND (${manga.origin} = 'local' OR ${manga.provider} = 'local'))`,
  ];
  if (localSeriesId) conditions.push(eq(mangaSeries.localSeriesId, localSeriesId));
  return db
    .select({
      localSeriesId: mangaSeries.localSeriesId,
      provider: mangaSeries.linkProvider,
      seriesId: mangaSeries.linkSeriesId,
      title: sql<string>`CASE WHEN ${mangaSeries.linkSeriesTitle} <> '' THEN ${mangaSeries.linkSeriesTitle} ELSE ${mangaSeries.seriesTitle} END`,
    })
    .from(mangaSeries)
    .where(and(...conditions))
    .orderBy(asc(mangaSeries.localSeriesId))
    .all()
    .map((row) => ({
      localSeriesId: row.localSeriesId,
      provider: row.provider ?? '',
      seriesId: row.seriesId ?? '',
      title: row.title,
    }));
}

export function insertMangaSeries(input: {
  localSeriesId: string;
  seriesTitle: string;
  description: string;
  tags: string[];
  metadata: unknown;
  metadataMissing?: boolean;
  localCoverPath?: string | null;
  organized?: boolean;
}): MangaSeriesRow {
  const existing = getMangaSeriesByLocalSeriesId(input.localSeriesId);
  const now = new Date();
  if (existing) {
    db.update(mangaSeries)
      .set({
        seriesTitle: input.seriesTitle,
        description: input.description,
        tags: JSON.stringify(input.tags),
        metadata: serializeMetadata(input.metadata),
        metadataMissing: input.metadataMissing ?? existing.metadataMissing,
        localCoverPath: input.localCoverPath ?? existing.localCoverPath,
        updatedAt: now,
      })
      .where(eq(mangaSeries.id, existing.id))
      .run();
    return getMangaSeriesByLocalSeriesId(input.localSeriesId)!;
  }
  db.insert(mangaSeries)
    .values({
      localSeriesId: input.localSeriesId,
      seriesTitle: input.seriesTitle,
      description: input.description,
      tags: JSON.stringify(input.tags),
      metadata: serializeMetadata(input.metadata),
      metadataMissing: input.metadataMissing ?? false,
      localCoverPath: input.localCoverPath ?? null,
      organized: input.organized ?? false,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  const inserted = getMangaSeriesByLocalSeriesId(input.localSeriesId);
  if (!inserted) throw new Error('failed to create manga series');
  return inserted;
}

/** 本地扫描时写入系列元数据，保留手动整理状态、关联与已下载章节。 */
export function upsertLocalMangaSeries(input: {
  localSeriesId: string;
  seriesTitle: string;
  description: string;
  tags: string[];
  metadata: unknown;
  metadataMissing: boolean;
  localCoverPath: string | null;
  defaultOrganized: boolean;
}): MangaSeriesRow {
  const existing = getMangaSeriesByLocalSeriesId(input.localSeriesId);
  const now = new Date();
  if (existing) {
    db.update(mangaSeries)
      .set({
        seriesTitle: input.seriesTitle,
        description: input.description,
        tags: JSON.stringify(input.tags),
        metadata: serializeMetadata(input.metadata),
        metadataMissing: input.metadataMissing,
        localCoverPath: input.localCoverPath,
        updatedAt: now,
      })
      .where(eq(mangaSeries.id, existing.id))
      .run();
    return getMangaSeriesByLocalSeriesId(input.localSeriesId)!;
  }
  return insertMangaSeries({
    localSeriesId: input.localSeriesId,
    seriesTitle: input.seriesTitle,
    description: input.description,
    tags: input.tags,
    metadata: input.metadata,
    metadataMissing: input.metadataMissing,
    localCoverPath: input.localCoverPath,
    organized: input.defaultOrganized,
  });
}

export function updateMangaSeriesMetadata(
  localSeriesId: string,
  values: {
    seriesTitle?: string;
    description?: string;
    tags?: string[];
    metadata?: unknown;
    metadataMissing?: boolean;
    linkSeriesCoverUrl?: string | null;
  },
): number {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (values.seriesTitle !== undefined) patch.seriesTitle = values.seriesTitle;
  if (values.description !== undefined) patch.description = values.description;
  if (values.tags !== undefined) patch.tags = JSON.stringify(values.tags);
  if (values.metadata !== undefined) patch.metadata = serializeMetadata(values.metadata);
  if (values.metadataMissing !== undefined) patch.metadataMissing = values.metadataMissing;
  if (values.linkSeriesCoverUrl !== undefined) {
    patch.linkSeriesCoverUrl = values.linkSeriesCoverUrl;
  }
  return getRunChanges(
    db.update(mangaSeries).set(patch).where(eq(mangaSeries.localSeriesId, localSeriesId)).run(),
  );
}

export function updateMangaSeriesOrganized(localSeriesId: string, organized: boolean): number {
  return getRunChanges(
    db
      .update(mangaSeries)
      .set({ organized, updatedAt: new Date() })
      .where(eq(mangaSeries.localSeriesId, localSeriesId))
      .run(),
  );
}

export function updateMangaSeriesLocalCoverPath(
  localSeriesId: string,
  localCoverPath: string | null,
): number {
  return getRunChanges(
    db
      .update(mangaSeries)
      .set({ localCoverPath, updatedAt: new Date() })
      .where(eq(mangaSeries.localSeriesId, localSeriesId))
      .run(),
  );
}

export function updateMangaSeriesLink(
  localSeriesId: string,
  link: {
    provider: string;
    providerName: string;
    seriesId: string;
    title: string;
    url?: string;
    coverUrl?: string | null;
  } | null,
): number {
  return getRunChanges(
    db
      .update(mangaSeries)
      .set({
        linkProvider: link?.provider ?? null,
        linkProviderName: link?.providerName ?? '',
        linkSeriesId: link?.seriesId ?? null,
        linkSeriesTitle: link?.title ?? '',
        linkSeriesUrl: link?.url ?? '',
        linkSeriesCoverUrl: link?.coverUrl ?? null,
        updatedAt: new Date(),
      })
      .where(eq(mangaSeries.localSeriesId, localSeriesId))
      .run(),
  );
}

export function updateMangaSeriesDownloadedChapters(
  localSeriesId: string,
  chapters: readonly MangaDownloadedChapter[],
): number {
  const unique = new Map<string, MangaDownloadedChapter>();
  for (const chapter of chapters) {
    if (!chapter.id) continue;
    unique.set(chapter.id, chapter);
  }
  return getRunChanges(
    db
      .update(mangaSeries)
      .set({
        downloadedChapters: JSON.stringify([...unique.values()]),
        updatedAt: new Date(),
      })
      .where(eq(mangaSeries.localSeriesId, localSeriesId))
      .run(),
  );
}

export function addMangaSeriesDownloadedChapters(
  localSeriesId: string,
  chapters: readonly MangaDownloadedChapter[],
): number {
  if (!chapters.length) return 0;
  const row = getMangaSeriesByLocalSeriesId(localSeriesId);
  if (!row) return 0;
  const current = parseMangaDownloadedChapters(row.downloadedChapters);
  const byId = new Map(current.map((chapter) => [chapter.id, chapter]));
  for (const chapter of chapters) {
    if (!chapter.id) continue;
    byId.set(chapter.id, chapter);
  }
  return updateMangaSeriesDownloadedChapters(localSeriesId, [...byId.values()]);
}

export function removeMangaSeriesDownloadedChapter(
  localSeriesId: string,
  chapterId: string,
): number {
  const row = getMangaSeriesByLocalSeriesId(localSeriesId);
  if (!row) return 0;
  const current = parseMangaDownloadedChapters(row.downloadedChapters);
  const next = current.filter((chapter) => chapter.id !== chapterId);
  if (next.length === current.length) return 0;
  return updateMangaSeriesDownloadedChapters(localSeriesId, next);
}

export function updateMangaSeriesUpdatePending(
  localSeriesId: string,
  updatePending: boolean,
): number {
  return getRunChanges(
    db
      .update(mangaSeries)
      .set({ updatePending, updatedAt: new Date() })
      .where(eq(mangaSeries.localSeriesId, localSeriesId))
      .run(),
  );
}

export function deleteMangaSeriesByLocalSeriesId(localSeriesId: string): number {
  return getRunChanges(
    db.delete(mangaSeries).where(eq(mangaSeries.localSeriesId, localSeriesId)).run(),
  );
}

export function listMangaRowsByLocalSeries(localSeriesId: string): MangaRow[] {
  return db
    .select()
    .from(manga)
    .where(eq(manga.localSeriesId, localSeriesId))
    .orderBy(asc(manga.chapterIndex), asc(manga.id))
    .all();
}

export function getMangaRowById(id: number): MangaRow | undefined {
  return db.select().from(manga).where(eq(manga.id, id)).get();
}

export function getMangaRowByProviderChapter(
  provider: string,
  seriesId: string,
  chapterId: string,
): MangaRow | undefined {
  return db
    .select()
    .from(manga)
    .where(
      and(
        eq(manga.provider, provider),
        eq(manga.seriesId, seriesId),
        eq(manga.chapterId, chapterId),
      ),
    )
    .get();
}

export function listAllLocalMangaRows(): MangaRow[] {
  return db
    .select()
    .from(manga)
    .where(sql`${manga.origin} = 'local' OR ${manga.provider} = 'local'`)
    .orderBy(asc(manga.id))
    .all();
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

export function deleteMangaRowsByLocalSeries(localSeriesId: string): number {
  return getRunChanges(db.delete(manga).where(eq(manga.localSeriesId, localSeriesId)).run());
}

export function upsertLocalMangaChapter(input: {
  localSeriesId: string;
  providerName?: string;
  seriesId: string;
  chapterId: string;
  chapterTitle: string;
  chapterIndex: number;
  pageCount: number | null;
  localPath: string;
  localCoverPath: string | null;
  fileSize: number | null;
  fileMtime: number | null;
}): number {
  const now = new Date();
  const existing = db
    .select()
    .from(manga)
    .where(
      and(
        eq(manga.provider, 'local'),
        eq(manga.seriesId, input.seriesId),
        eq(manga.chapterId, input.chapterId),
      ),
    )
    .get();
  const shared = {
    providerName: input.providerName ?? '本地',
    localSeriesId: input.localSeriesId,
    chapterTitle: input.chapterTitle,
    chapterIndex: input.chapterIndex,
    pageCount: input.pageCount,
    localPath: input.localPath,
    localCoverPath: input.localCoverPath,
    downloadStatus: 'done',
    downloadError: '',
    fileSize: input.fileSize,
    fileMtime: input.fileMtime,
    origin: 'local',
    quality: 'local',
    updatedAt: now,
  };
  if (existing) {
    db.update(manga).set(shared).where(eq(manga.id, existing.id)).run();
    return existing.id;
  }
  db.insert(manga)
    .values({
      ...shared,
      provider: 'local',
      seriesId: input.seriesId,
      chapterId: input.chapterId,
      createdAt: now,
      downloadedAt: now,
    })
    .run();
  const inserted = db
    .select({ id: manga.id })
    .from(manga)
    .where(
      and(
        eq(manga.provider, 'local'),
        eq(manga.seriesId, input.seriesId),
        eq(manga.chapterId, input.chapterId),
      ),
    )
    .get();
  if (!inserted) throw new Error('failed to save local manga chapter');
  return inserted.id;
}

export function upsertRemoteMangaChapters(
  inputs: ReadonlyArray<{
    localSeriesId: string;
    provider: string;
    providerName: string;
    seriesId: string;
    chapterId: string;
    chapterTitle: string;
    chapterIndex: number;
    pageCount?: number;
    quality: string;
    localPath: string;
    localCoverPath: string | null;
  }>,
): MangaRow[] {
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
      if (existing) {
        tx.update(manga)
          .set({
            localSeriesId: input.localSeriesId,
            providerName: input.providerName,
            chapterTitle: existing.chapterTitle || input.chapterTitle,
            chapterIndex: input.chapterIndex,
            ...(input.pageCount !== undefined ? { pageCount: input.pageCount } : {}),
            localPath: existing.localPath ?? input.localPath,
            localCoverPath: existing.localCoverPath ?? input.localCoverPath,
            quality: input.quality,
            updatedAt: now,
          })
          .where(eq(manga.id, existing.id))
          .run();
        savedIds.push(existing.id);
      } else {
        tx.insert(manga)
          .values({
            localSeriesId: input.localSeriesId,
            provider: input.provider,
            providerName: input.providerName,
            seriesId: input.seriesId,
            chapterId: input.chapterId,
            chapterTitle: input.chapterTitle,
            chapterIndex: input.chapterIndex,
            ...(input.pageCount !== undefined ? { pageCount: input.pageCount } : {}),
            quality: input.quality,
            localPath: input.localPath,
            localCoverPath: input.localCoverPath,
            downloadStatus: 'none',
            downloadError: '',
            origin: 'managed',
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
    chapterId?: string;
    chapterTitle?: string;
    chapterIndex?: number;
    downloadStatus?: string;
    downloadError?: string;
    localPath?: string | null;
    localCoverPath?: string | null;
    pageCount?: number | null;
    fileSize?: number | null;
    fileMtime?: number | null;
    sha256?: string | null;
    downloadedAt?: Date | null;
  },
): void {
  db.update(manga)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(manga.id, id))
    .run();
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

export function resolveMangaLibraryLocalSeriesId(
  provider: string,
  seriesId: string,
): string | undefined {
  const linked = getMangaSeriesByLink(provider, seriesId);
  if (linked?.localSeriesId) return linked.localSeriesId;
  const row = db
    .select({ localSeriesId: manga.localSeriesId })
    .from(manga)
    .where(and(eq(manga.provider, provider), eq(manga.seriesId, seriesId)))
    .limit(1)
    .get();
  return row?.localSeriesId || undefined;
}
