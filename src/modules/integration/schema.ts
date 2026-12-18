import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { findPicProvider } from './providers/index.js';
import type { PicCategory } from './types.js';

export const externalFiles = sqliteTable(
  'velo_files_external',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    source: text('source').notNull(),
    sourceName: text('source_name').notNull().default(''),
    sourceType: text('source_type').notNull().default('provider'),
    mediaType: text('media_type').notNull().default('image'),
    category: integer('category'),
    externalId: text('external_id').notNull().default(''),
    seriesId: text('series_id').notNull().default(''),
    seriesUrl: text('series_url').notNull().default(''),
    position: integer('position').notNull().default(0),
    title: text('title').notNull().default(''),
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    description: text('description').notNull().default(''),
    tags: text('tags').notNull().default('[]'),
    aiTags: text('ai_tags').notNull().default('[]'),
    keywords: text('keywords').notNull().default(''),
    metadata: text('metadata').notNull().default('{}'),
    remoteUrl: text('remote_url'),
    localPath: text('local_path'),
    mimeType: text('mime_type').notNull().default(''),
    fileSize: integer('file_size'),
    sha256: text('sha256'),
    width: integer('width'),
    height: integer('height'),
    durationMs: integer('duration_ms'),
    perceptualHash: text('perceptual_hash'),
    downloadStatus: text('download_status').notNull().default('none'),
    downloadError: text('download_error').notNull().default(''),
    downloadedAt: integer('downloaded_at', { mode: 'timestamp_ms' }),
    lastCheckedAt: integer('last_checked_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('velo_files_external_remote_url_unique').on(table.remoteUrl),
    uniqueIndex('velo_files_external_local_path_unique').on(table.localPath),
    index('velo_files_external_source_category_idx').on(table.source, table.category),
    index('velo_files_external_series_idx').on(table.source, table.seriesId, table.position),
    index('velo_files_external_media_type_category_idx').on(table.mediaType, table.category),
    index('velo_files_external_download_status_idx').on(table.downloadStatus),
    index('velo_files_external_sha256_idx').on(table.sha256),
    index('velo_files_external_source_published_at_idx').on(table.source, table.publishedAt),
  ],
);

export type RandomPicQuery = {
  category?: PicCategory;
  keyword?: string;
  provider?: string;
};

export type RandomPicQueryError = 'invalidCategory' | 'invalidProvider' | 'invalidRequest';

export type ParsedRandomPicQuery =
  | { ok: true; value: RandomPicQuery }
  | { ok: false; message: RandomPicQueryError };

export function parseRandomPicQuery(input: {
  category?: string;
  keyword?: string;
  provider?: string;
}): ParsedRandomPicQuery {
  const rawCategory = input.category?.trim();
  let category: PicCategory | undefined;
  if (rawCategory) {
    if (rawCategory === '1') category = 1;
    else if (rawCategory === '2') category = 2;
    else return { ok: false, message: 'invalidCategory' };
  }

  const keyword = input.keyword?.trim() || undefined;
  if (keyword && keyword.length > 200) return { ok: false, message: 'invalidRequest' };

  const rawProvider = input.provider?.trim() || undefined;
  let providerKey: string | undefined;
  if (rawProvider) {
    const provider = findPicProvider(rawProvider);
    if (!provider) return { ok: false, message: 'invalidProvider' };
    if (category && provider.category !== category) {
      return { ok: false, message: 'invalidProvider' };
    }
    providerKey = provider.key;
  }

  return {
    ok: true,
    value: {
      ...(category ? { category } : {}),
      ...(keyword ? { keyword } : {}),
      ...(providerKey ? { provider: providerKey } : {}),
    },
  };
}

export const PIC_SEARCH_MAX_PAGE_SIZE = 100;

export type PicSearchQuery = RandomPicQuery & {
  page: number;
  pageSize: number;
};

export type PicSearchQueryError = RandomPicQueryError | 'invalidPagination';

export type ParsedPicSearchQuery =
  | { ok: true; value: PicSearchQuery }
  | { ok: false; message: PicSearchQueryError };

export function parsePicSearchQuery(input: {
  category?: string;
  keyword?: string;
  provider?: string;
  page?: string;
  pageSize?: string;
}): ParsedPicSearchQuery {
  const parsed = parseRandomPicQuery(input);
  if (!parsed.ok) return parsed;

  const rawPage = input.page?.trim();
  const rawPageSize = input.pageSize?.trim();
  const page = rawPage ? Number(rawPage) : 1;
  const pageSize = rawPageSize ? Number(rawPageSize) : 20;
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > PIC_SEARCH_MAX_PAGE_SIZE
  ) {
    return { ok: false, message: 'invalidPagination' };
  }

  return {
    ok: true,
    value: {
      ...parsed.value,
      page,
      pageSize,
    },
  };
}
