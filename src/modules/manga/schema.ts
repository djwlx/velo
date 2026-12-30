import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const manga = sqliteTable(
  'velo_manga',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    provider: text('provider').notNull(),
    providerName: text('provider_name').notNull().default(''),
    seriesId: text('series_id').notNull(),
    localSeriesId: text('local_series_id').notNull().default(''),
    seriesTitle: text('series_title').notNull().default(''),
    seriesUrl: text('series_url').notNull().default(''),
    seriesCoverUrl: text('series_cover_url'),
    description: text('description').notNull().default(''),
    tags: text('tags').notNull().default('[]'),
    metadata: text('metadata').notNull().default('{}'),
    chapterId: text('chapter_id').notNull(),
    chapterTitle: text('chapter_title').notNull().default(''),
    chapterIndex: integer('chapter_index').notNull().default(1),
    pageCount: integer('page_count'),
    quality: text('quality').notNull().default('original'),
    localPath: text('local_path'),
    localCoverPath: text('local_cover_path'),
    downloadStatus: text('download_status').notNull().default('none'),
    downloadError: text('download_error').notNull().default(''),
    fileSize: integer('file_size'),
    fileMtime: integer('file_mtime', { mode: 'number' }),
    sha256: text('sha256'),
    origin: text('origin').notNull().default('managed'),
    downloadedAt: integer('downloaded_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('velo_manga_provider_series_chapter_unique').on(
      table.provider,
      table.seriesId,
      table.chapterId,
    ),
    index('velo_manga_series_idx').on(table.provider, table.seriesId, table.chapterIndex),
    index('velo_manga_local_series_idx').on(table.localSeriesId, table.chapterIndex),
    index('velo_manga_download_status_idx').on(table.downloadStatus),
    index('velo_manga_updated_at_idx').on(table.updatedAt),
  ],
);

export const mangaSource = sqliteTable(
  'velo_manga_source',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    localSeriesId: text('local_series_id').notNull(),
    provider: text('provider').notNull(),
    providerName: text('provider_name').notNull().default(''),
    providerSeriesId: text('provider_series_id').notNull(),
    title: text('title').notNull().default(''),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('velo_manga_source_provider_series_unique').on(
      table.provider,
      table.providerSeriesId,
    ),
    index('velo_manga_source_local_series_idx').on(table.localSeriesId),
  ],
);

export type MangaRow = typeof manga.$inferSelect;
export type NewMangaRow = typeof manga.$inferInsert;
export type MangaSourceRow = typeof mangaSource.$inferSelect;
