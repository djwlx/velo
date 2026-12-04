import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import type { FileInfo } from '../../../libs/pan115/index.js';
import { Client115 } from '../../../libs/pan115/index.js';
import { randomInt } from '../../../utils/number.js';
import { fail, success } from '../../../utils/response.js';
import { buildContentDisposition, escapeHtml } from '../../../utils/string.js';
import { formatLocalDate } from '../../../utils/time.js';
import { RANDOM_PIC_ACCESS_METRIC } from '../../statistics/metrics.js';
import { incrementDailyStatistic } from '../../statistics/repository.js';
import {
  getFileByIndex,
  getFileByPickCode,
  getFileCount,
} from '../repositories/files.js';
import type { Pan115Env } from '../types.js';
import { createCacheHandler, createClearHandler } from './cache.js';
import { is115LocalProxyEnabled, redirectTo115 } from './download.js';

const PIC_CACHE_LOCK_KEY = 'pan115-pic-cache';
const PIC_STREAM_PATH = '/api/115/pic/random';
const PICK_CODE_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const DOWNLOAD_INFO_CACHE_TTL_MS = 10 * 60 * 1000;
const DOWNLOAD_INFO_CACHE_MAX_ENTRIES = 100;

type CachedDownloadInfo = {
  fileInfo: FileInfo;
  expiresAt: number;
};

const downloadInfoCache = new Map<string, CachedDownloadInfo>();

function downloadInfoKey(client115: Client115, pickCode: string): string {
  return `${client115.userAgent}\n${pickCode}`;
}

function pruneDownloadInfoCache(now: number): void {
  for (const [key, entry] of downloadInfoCache) {
    if (entry.expiresAt <= now) downloadInfoCache.delete(key);
  }
  while (downloadInfoCache.size >= DOWNLOAD_INFO_CACHE_MAX_ENTRIES) {
    const oldestKey = downloadInfoCache.keys().next().value;
    if (oldestKey === undefined) break;
    downloadInfoCache.delete(oldestKey);
  }
}

/**
 * 缓存图片下载直链，主要避免 JSON 选图后紧接着的图片请求重复调用 downurl。
 * 随机图片本身每次不同，但这两个请求使用的是同一个 pickCode。
 */
async function resolveDownloadInfo(
  client115: Client115,
  pickCode: string,
): Promise<FileInfo> {
  const key = downloadInfoKey(client115, pickCode);
  const now = Date.now();
  const cached = downloadInfoCache.get(key);
  if (cached && cached.expiresAt > now) return cached.fileInfo;
  if (cached) downloadInfoCache.delete(key);

  const fileInfo = await client115.download.getUrl({ pickCode });
  const cachedAt = Date.now();
  pruneDownloadInfoCache(cachedAt);
  downloadInfoCache.set(key, {
    fileInfo,
    expiresAt: cachedAt + DOWNLOAD_INFO_CACHE_TTL_MS,
  });
  return fileInfo;
}

export const getRandomPic: Handler<Pan115Env> = async (c) => {
  c.header('Cache-Control', 'no-store');
  const cookie = c.get('cookie115');
  const userAgent = c.req.header('User-Agent');
  const mode = c.req.query('mode');
  const isModeJson = mode === 'json';
  const isModeHtml = mode === 'html';
  const requestedPickCode = c.req.query('pickCode')?.trim();

  if (requestedPickCode && !PICK_CODE_PATTERN.test(requestedPickCode)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }

  const client115 = new Client115({ cookie, userAgent });
  const pic = requestedPickCode
    ? getFileByPickCode('PIC', requestedPickCode)
    : (() => {
        const count = getFileCount('PIC');
        return count ? getFileByIndex('PIC', randomInt(0, count - 1)) : undefined;
      })();

  if (!pic) {
    return c.json(fail('noCachedPic', ErrorCode.ResourceNotFound), 404);
  }

  const isRandomPick = !requestedPickCode;
  const fileInfo = await resolveDownloadInfo(client115, pic.pc_code);
  const localProxy = is115LocalProxyEnabled();
  const streamUrl = `${PIC_STREAM_PATH}?pickCode=${encodeURIComponent(pic.pc_code)}`;
  const imageUrl = localProxy ? streamUrl : fileInfo.url;
  const payload = {
    pickCode: pic.pc_code,
    fileId: fileInfo.file_id,
    pid: pic.cid ?? null,
    name: fileInfo.file_name || pic.name,
    mime: fileInfo.mime,
    sizeBytes: fileInfo.file_size || pic.size_bytes,
    url: imageUrl,
  };

  if (isModeJson) {
    if (isRandomPick) incrementDailyStatistic(RANDOM_PIC_ACCESS_METRIC, formatLocalDate());
    return c.json(success(payload));
  }

  if (isModeHtml) {
    const url = escapeHtml(imageUrl);
    const name = escapeHtml(payload.name);
    if (isRandomPick) incrementDailyStatistic(RANDOM_PIC_ACCESS_METRIC, formatLocalDate());
    return c.html(
      `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name}</title></head><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#000"><img src="${url}" alt="${name}" style="max-width:100%;max-height:100vh"></body></html>`,
    );
  }

  if (!localProxy) {
    if (isRandomPick) incrementDailyStatistic(RANDOM_PIC_ACCESS_METRIC, formatLocalDate());
    return redirectTo115(c, fileInfo.url);
  }

  const res = await fetch(fileInfo.url, {
    headers: {
      'User-Agent': client115.userAgent,
      Referer: 'https://115.com/',
    },
  });
  if (!res.ok || !res.body) {
    throw new Error(`download failed: ${res.status}`);
  }
  if (isRandomPick) incrementDailyStatistic(RANDOM_PIC_ACCESS_METRIC, formatLocalDate());
  return new Response(res.body, {
    status: res.status,
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Type': fileInfo.mime,
      'Content-Length': res.headers.get('Content-Length') ?? fileInfo.file_size,
      'Content-Disposition': buildContentDisposition(fileInfo.file_name),
      // 避免 Nginx 等反向代理缓冲响应，保证图片可以边下载边显示。
      'X-Accel-Buffering': 'no',
    },
  });
};

export const cacheFileIdInDB = createCacheHandler('PIC', PIC_CACHE_LOCK_KEY, 'picCacheRunning');

export const clearPicsHandler = createClearHandler('PIC', PIC_CACHE_LOCK_KEY, 'picCacheRunning');
