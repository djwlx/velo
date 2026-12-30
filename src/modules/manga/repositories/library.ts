import { and, asc, count, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import { db, getRunChanges } from '../../../libs/db/index.js';
import { manga, mangaSource } from '../schema.js';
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
  metadata: string;
  localCoverPath: string | null;
  chapterCount: number;
  localChapterCount: number;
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
      metadata: sql<string>`max(${manga.metadata})`,
      localCoverPath: sql<string | null>`max(${manga.localCoverPath})`,
      chapterCount: count(),
      localChapterCount: sql<number>`sum(case when ${manga.origin} = 'local' then 1 else 0 end)`,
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
      localSeriesId: mangaSource.localSeriesId,
      provider: mangaSource.provider,
      providerName: mangaSource.providerName,
      seriesId: mangaSource.providerSeriesId,
      title: mangaSource.title,
    })
    .from(mangaSource)
    .where(inArray(mangaSource.localSeriesId, [...localSeriesIds]))
    .orderBy(
      asc(mangaSource.localSeriesId),
      asc(mangaSource.provider),
      asc(mangaSource.providerSeriesId),
    )
    .all();
}

export type MangaLibraryAssociationRow = {
  id: number;
  localSeriesId: string;
  provider: string;
  providerName: string;
  providerSeriesId: string;
  title: string;
};

export function listMangaAssociations(localSeriesId?: string): MangaLibraryAssociationRow[] {
  return db
    .select({
      id: mangaSource.id,
      localSeriesId: mangaSource.localSeriesId,
      provider: mangaSource.provider,
      providerName: mangaSource.providerName,
      providerSeriesId: mangaSource.providerSeriesId,
      title: mangaSource.title,
    })
    .from(mangaSource)
    .where(localSeriesId ? eq(mangaSource.localSeriesId, localSeriesId) : undefined)
    .orderBy(
      asc(mangaSource.localSeriesId),
      asc(mangaSource.provider),
      asc(mangaSource.providerSeriesId),
    )
    .all();
}

export function getMangaAssociationBySource(
  provider: string,
  providerSeriesId: string,
): MangaLibraryAssociationRow | undefined {
  return db
    .select({
      id: mangaSource.id,
      localSeriesId: mangaSource.localSeriesId,
      provider: mangaSource.provider,
      providerName: mangaSource.providerName,
      providerSeriesId: mangaSource.providerSeriesId,
      title: mangaSource.title,
    })
    .from(mangaSource)
    .where(
      and(eq(mangaSource.provider, provider), eq(mangaSource.providerSeriesId, providerSeriesId)),
    )
    .get();
}

export function upsertMangaAssociation(input: {
  localSeriesId: string;
  provider: string;
  providerName: string;
  providerSeriesId: string;
  title: string;
}): MangaLibraryAssociationRow {
  const existing = getMangaAssociationBySource(input.provider, input.providerSeriesId);
  const now = new Date();
  if (existing) {
    db.update(mangaSource)
      .set({
        localSeriesId: input.localSeriesId,
        providerName: input.providerName,
        title: input.title,
        updatedAt: now,
      })
      .where(eq(mangaSource.id, existing.id))
      .run();
    return {
      ...existing,
      localSeriesId: input.localSeriesId,
      providerName: input.providerName,
      title: input.title,
    };
  }
  db.insert(mangaSource)
    .values({
      localSeriesId: input.localSeriesId,
      provider: input.provider,
      providerName: input.providerName,
      providerSeriesId: input.providerSeriesId,
      title: input.title,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  const inserted = getMangaAssociationBySource(input.provider, input.providerSeriesId);
  if (!inserted) throw new Error('failed to save manga association');
  return inserted;
}

export function deleteMangaAssociation(
  localSeriesId: string,
  provider: string,
  providerSeriesId: string,
): number {
  return getRunChanges(
    db
      .delete(mangaSource)
      .where(
        and(
          eq(mangaSource.localSeriesId, localSeriesId),
          eq(mangaSource.provider, provider),
          eq(mangaSource.providerSeriesId, providerSeriesId),
        ),
      )
      .run(),
  );
}

export function deleteMangaAssociationsByLocalSeries(localSeriesId: string): number {
  return getRunChanges(
    db.delete(mangaSource).where(eq(mangaSource.localSeriesId, localSeriesId)).run(),
  );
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
      localSeriesId: mangaSource.localSeriesId,
      provider: mangaSource.provider,
      seriesId: mangaSource.providerSeriesId,
      title: sql<string>`coalesce(max(nullif(${mangaSource.title}, '')), ${mangaSource.providerSeriesId})`,
    })
    .from(mangaSource)
    .where(localSeriesId ? eq(mangaSource.localSeriesId, localSeriesId) : undefined)
    .groupBy(mangaSource.localSeriesId, mangaSource.provider, mangaSource.providerSeriesId)
    .orderBy(
      asc(mangaSource.localSeriesId),
      asc(mangaSource.provider),
      asc(mangaSource.providerSeriesId),
    )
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
  const association = getMangaAssociationBySource(provider, seriesId);
  if (association?.localSeriesId) return association.localSeriesId;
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

export function listAllLocalMangaRows(): MangaRow[] {
  return db
    .select()
    .from(manga)
    .where(or(eq(manga.origin, 'local'), eq(manga.provider, 'local')))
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

export function updateMangaSeriesLocalCoverPath(
  localSeriesId: string,
  localCoverPath: string | null,
): number {
  return getRunChanges(
    db
      .update(manga)
      .set({ localCoverPath, updatedAt: new Date() })
      .where(eq(manga.localSeriesId, localSeriesId))
      .run(),
  );
}

export type UpsertLocalMangaChapterInput = {
  localSeriesId: string;
  providerName: string;
  seriesId: string;
  seriesTitle: string;
  description: string;
  tags: string[];
  metadata: unknown;
  chapterId: string;
  chapterTitle: string;
  chapterIndex: number;
  pageCount: number | null;
  localPath: string;
  localCoverPath: string | null;
  fileSize: number | null;
  fileMtime: number | null;
};

export function upsertLocalMangaChapter(input: UpsertLocalMangaChapterInput): number {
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
    providerName: input.providerName,
    localSeriesId: input.localSeriesId,
    seriesTitle: input.seriesTitle,
    description: input.description,
    tags: JSON.stringify(input.tags),
    metadata: serializeMetadata(input.metadata),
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
