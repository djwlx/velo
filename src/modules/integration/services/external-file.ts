import { rootLogger } from '../../../libs/logger.js';
import { findPicProvider } from '../providers/index.js';
import { listExternalFileRowsBySeries } from '../repositories/external-files.js';
import type { CachedPicRow } from '../repositories/external-files.js';
import { formatUtcDate } from '../utils/cache-dates.js';
import { cacheProviderPicsForDate } from './cache.js';
import {
  ExternalImageFetchError,
  fetchProviderImageBySource,
  saveExternalImageBytes,
} from './image.js';
import { localFileExists, readLocalImage } from './local-files.js';

export type OpenedExternalFile = {
  body: NonNullable<Response['body']>;
  contentType: string;
};

class MissingRemoteUrlError extends Error {
  constructor() {
    super('缺少远程链接');
    this.name = 'MissingRemoteUrlError';
  }
}

const RECACHE_STATUSES = new Set([403, 404, 410]);
const pendingLocalizations = new Map<number, Promise<CachedPicRow>>();

function hasLocalFile(row: CachedPicRow): boolean {
  return Boolean(row.localPath && localFileExists(row.localPath));
}

function isRecacheableError(error: unknown): boolean {
  if (error instanceof MissingRemoteUrlError) return true;
  return error instanceof ExternalImageFetchError && RECACHE_STATUSES.has(error.status);
}

async function cacheRemoteFile(row: CachedPicRow): Promise<CachedPicRow> {
  const remoteUrl = row.remoteUrl?.trim();
  if (!remoteUrl) throw new MissingRemoteUrlError();
  const image = await fetchProviderImageBySource(row.source, remoteUrl);
  const bytes = new Uint8Array(await new Response(image.body).arrayBuffer());
  return saveExternalImageBytes(row, bytes, image.contentType);
}

/** 远程地址失效时，重新向提供方拉取该行所在日期的内容，按同一位置找到新的图片地址并刷新缓存。 */
async function recacheRow(row: CachedPicRow): Promise<CachedPicRow | null> {
  const provider = findPicProvider(row.source);
  if (!provider) return null;
  const date = formatUtcDate(row.publishedAt ?? row.createdAt);
  const pics = await provider.listByDate(date);
  const nextUrl = pics.find((pic) => pic.id === row.seriesId)?.images[row.position]?.url;
  if (!nextUrl) return null;
  cacheProviderPicsForDate(provider, date, pics);
  return (
    listExternalFileRowsBySeries(row.source, row.seriesId).find(
      (item) => item.remoteUrl === nextUrl,
    ) ?? null
  );
}

async function localizeRow(row: CachedPicRow): Promise<CachedPicRow> {
  try {
    return await cacheRemoteFile(row);
  } catch (error) {
    if (!isRecacheableError(error)) throw error;
    rootLogger.warn({ err: error, fileId: row.id }, 'external file remote missing, recaching');
    const refreshed = await recacheRow(row);
    if (!refreshed) throw error;
    if (hasLocalFile(refreshed)) return refreshed;
    return cacheRemoteFile(refreshed);
  }
}

/**
 * 保证外部图片已经存在于本地：本地有效直接返回；缺失时从远程缓存；远程失效时重新缓存。
 * 同一条记录的并发请求共享同一个落盘任务，且不受单个请求取消的影响。
 */
export async function ensureExternalFileLocal(row: CachedPicRow): Promise<CachedPicRow> {
  if (hasLocalFile(row)) return row;
  const pending = pendingLocalizations.get(row.id);
  if (pending) return pending;
  const task = localizeRow(row).finally(() => {
    pendingLocalizations.delete(row.id);
  });
  pendingLocalizations.set(row.id, task);
  return task;
}

export async function openExternalFile(row: CachedPicRow): Promise<OpenedExternalFile> {
  const cached = await ensureExternalFileLocal(row);
  const local = cached.localPath ? await readLocalImage(cached.localPath) : null;
  if (!local) throw new Error('local external file unavailable');
  return { body: local.body, contentType: cached.mimeType || local.contentType };
}
