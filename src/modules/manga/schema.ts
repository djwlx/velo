import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const mangaSeries = sqliteTable(
  'velo_manga_series',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    localSeriesId: text('local_series_id').notNull(),
    seriesTitle: text('series_title').notNull().default(''),
    description: text('description').notNull().default(''),
    tags: text('tags').notNull().default('[]'),
    metadata: text('metadata').notNull().default('{}'),
    metadataMissing: integer('metadata_missing', { mode: 'boolean' }).notNull().default(false),
    localCoverPath: text('local_cover_path'),
    organized: integer('organized', { mode: 'boolean' }).notNull().default(false),
    linkProvider: text('link_provider'),
    linkProviderName: text('link_provider_name').notNull().default(''),
    linkSeriesId: text('link_series_id'),
    linkSeriesTitle: text('link_series_title').notNull().default(''),
    linkSeriesUrl: text('link_series_url').notNull().default(''),
    linkSeriesCoverUrl: text('link_series_cover_url'),
    downloadedChapters: text('downloaded_chapters').notNull().default('[]'),
    updatePending: integer('update_pending', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('velo_manga_series_local_unique').on(table.localSeriesId),
    uniqueIndex('velo_manga_series_link_unique').on(table.linkProvider, table.linkSeriesId),
    index('velo_manga_series_organized_idx').on(table.organized),
    index('velo_manga_series_updated_at_idx').on(table.updatedAt),
  ],
);

export const manga = sqliteTable(
  'velo_manga',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    provider: text('provider').notNull(),
    providerName: text('provider_name').notNull().default(''),
    seriesId: text('series_id').notNull(),
    localSeriesId: text('local_series_id').notNull().default(''),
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

export type MangaRow = typeof manga.$inferSelect;
export type NewMangaRow = typeof manga.$inferInsert;
export type MangaSeriesRow = typeof mangaSeries.$inferSelect;
export type NewMangaSeriesRow = typeof mangaSeries.$inferInsert;
export type MangaProviderKey = 'picacg' | 'ehentai' | 'jmcomic';

export type ProviderRequestOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Provider-specific image quality value used when fetching pages or images. */
  quality?: string;
};

export type ProviderSearchOptions = ProviderRequestOptions & {
  keyword: string;
  page?: number;
};

export type ProviderSeriesSummary = {
  provider: MangaProviderKey;
  id: string;
  title: string;
  author?: string;
  coverUrl?: string;
  tags: string[];
  bookCount?: number;
  pageCount?: number;
  description?: string;
  pageUrl?: string;
};

export type ProviderSeries = ProviderSeriesSummary & {
  aliases?: string[];
  authors?: string[];
  artists?: string[];
  status?: string;
  publishedAt?: string;
};

export type ProviderChapter = {
  provider: MangaProviderKey;
  id: string;
  seriesId: string;
  title: string;
  index: number;
  pageCount?: number;
  updatedAt?: string;
};

export type ProviderPageTransform = {
  type: 'jm-scramble';
  segments: number;
  aid: string;
};

export type ProviderPage = {
  provider: MangaProviderKey;
  index: number;
  /** Direct image URL for Pica/JM, or the page view URL for E-Hentai. */
  url: string;
  transform?: ProviderPageTransform;
};

export type ProviderSearchResult = {
  provider: MangaProviderKey;
  providerName: string;
  page: number;
  total?: number;
  hasNext: boolean;
  items: ProviderSeriesSummary[];
};

export type ProviderConnectionResult = {
  available: boolean;
  message?: string;
  avatarUrl?: string;
};

export type ProviderImageLimit = {
  used: number;
  total: number;
  remaining: number;
  resetCostGp?: number;
  restricted: boolean;
};

export type ProviderDownloadInfo = {
  provider: MangaProviderKey;
  quality: string;
  gpRequired: boolean;
  loginRequired: boolean;
  loggedIn: boolean;
  gpBalance?: number;
  credits?: number;
  costGp?: number | null;
  costLabel?: string;
  sufficient?: boolean | null;
  imageLimit?: ProviderImageLimit;
};

export type ProviderImageResult = {
  data: Uint8Array;
  contentType: string;
};

export type MangaProviderSummary = {
  key: MangaProviderKey;
  name: string;
  configured: boolean;
  requiresAuth: boolean;
  identifier: string;
  username?: string;
  avatarUrl?: string;
  detail: string;
};
