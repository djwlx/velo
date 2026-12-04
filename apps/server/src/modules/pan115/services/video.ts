import { ErrorCode } from '@velo/shared';
import type { Context, Handler } from 'hono';

import type { FileInfo } from '../../../libs/pan115/index.js';
import { Client115 } from '../../../libs/pan115/index.js';
import { randomInt } from '../../../utils/number.js';
import { fail, success } from '../../../utils/response.js';
import { formatLocalDate } from '../../../utils/time.js';
import { RANDOM_VIDEO_ACCESS_METRIC } from '../../statistics/metrics.js';
import { incrementDailyStatistic } from '../../statistics/repository.js';
import {
  getAvailableFileByIndex,
  getAvailableFileCount,
  getFileByIndex,
  getFileByPickCode,
  getFileCount,
} from '../repositories/files.js';
import type { Pan115Env } from '../types.js';
import { createCacheHandler, createClearHandler } from './cache.js';
import { is115LocalProxyEnabled, redirectTo115 } from './download.js';

const VIDEO_CACHE_LOCK_KEY = 'pan115-video-cache';
const VIDEO_STREAM_PATH = '/api/115/video/random';
const MAX_EXCLUDED_PICK_CODES = 500;
const PICK_CODE_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const DOWNLOAD_INFO_CACHE_TTL_MS = 30 * 60 * 1000;
const DOWNLOAD_INFO_CACHE_MAX_ENTRIES = 500;

type HonoContext = Context<Pan115Env>;

type CachedDownloadInfo = {
  fileInfo: FileInfo;
  expiresAt: number;
};

const downloadInfoCache = new Map<string, CachedDownloadInfo>();
const downloadInfoInflight = new Map<string, Promise<FileInfo>>();

function downloadInfoKey(client: Client115, pickCode: string): string {
  return `${client.userAgent}\n${pickCode}`;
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

function invalidateDownloadInfo(client: Client115, pickCode: string): void {
  const key = downloadInfoKey(client, pickCode);
  downloadInfoCache.delete(key);
  downloadInfoInflight.delete(key);
}

/**
 * 缓存 115 下载直链，避免播放器每次拖动进度都重新请求 downurl。
 *
 * OpenList 的 115 驱动使用 LinkCacheUA，即按文件 + User-Agent 缓存约 30 分钟。
 * 这里做同样的事情，并用 inflight Promise 合并并发请求。
 */
async function resolveDownloadInfo(client: Client115, pickCode: string): Promise<FileInfo> {
  const key = downloadInfoKey(client, pickCode);
  const now = Date.now();
  const cached = downloadInfoCache.get(key);
  if (cached && cached.expiresAt > now) return cached.fileInfo;
  if (cached) downloadInfoCache.delete(key);

  const inflight = downloadInfoInflight.get(key);
  if (inflight) return inflight;

  const pending = client.download
    .getUrl({ pickCode })
    .then((fileInfo) => {
      const cachedAt = Date.now();
      pruneDownloadInfoCache(cachedAt);
      downloadInfoCache.set(key, {
        fileInfo,
        expiresAt: cachedAt + DOWNLOAD_INFO_CACHE_TTL_MS,
      });
      return fileInfo;
    })
    .finally(() => {
      downloadInfoInflight.delete(key);
    });

  downloadInfoInflight.set(key, pending);
  return pending;
}

function createClient115(c: HonoContext): Client115 {
  return new Client115({
    cookie: c.get('cookie115'),
    userAgent: c.req.header('User-Agent'),
  });
}

export function parseExcludedPickCodes(values: string[]): string[] {
  return [
    ...new Set(
      values
        .flatMap((value) => value.split(','))
        .map((value) => value.trim())
        .filter((value) => PICK_CODE_PATTERN.test(value)),
    ),
  ].slice(0, MAX_EXCLUDED_PICK_CODES);
}

const VIDEO_RESPONSE_HEADERS = [
  'accept-ranges',
  'content-length',
  'content-range',
  'etag',
  'last-modified',
] as const;

export function createVideoResponseHeaders(upstream: Headers, mime?: string): Headers {
  const headers = new Headers();
  const contentType =
    mime ||
    upstream.get('content-type')?.split(';')[0]?.trim() ||
    'application/octet-stream';
  headers.set('Content-Type', contentType);
  headers.set('Cache-Control', 'private, no-store');

  for (const name of VIDEO_RESPONSE_HEADERS) {
    const value = upstream.get(name);
    if (value) headers.set(name, value);
  }
  if (!headers.has('Accept-Ranges')) headers.set('Accept-Ranges', 'bytes');

  return headers;
}

/**
 * 将 115 CDN 的文件流原样代理给浏览器。
 *
 * 这里按 OpenList 的方式实现：播放地址使用普通下载直链，通过透传
 * `Range` / `If-Range` 实现拖动进度；不依赖 115 的 `/files/video` 转码接口。
 */
const proxyUpstream = async (
  c: HonoContext,
  client115: Client115,
  url: string,
  mime?: string,
): Promise<Response> => {
  const headers: Record<string, string> = {
    Accept: '*/*',
    Cookie: c.get('cookie115'),
    Referer: 'https://115.com/',
    'User-Agent': client115.userAgent,
  };
  const range = c.req.header('Range');
  if (range) headers.Range = range;
  const ifRange = c.req.header('If-Range');
  if (ifRange) headers['If-Range'] = ifRange;

  const method = c.req.method === 'HEAD' ? 'HEAD' : 'GET';
  const upstream = await fetch(url, { method, headers });
  if (upstream.status !== 416 && (!upstream.ok || (method !== 'HEAD' && !upstream.body))) {
    throw new Error(`115 video stream request failed: ${upstream.status}`);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: createVideoResponseHeaders(upstream.headers, mime),
  });
};

async function proxyResolvedVideo(
  c: HonoContext,
  client115: Client115,
  pickCode: string,
  fileInfo: FileInfo,
): Promise<Response> {
  if (!is115LocalProxyEnabled()) return redirectTo115(c, fileInfo.url);

  try {
    return await proxyUpstream(c, client115, fileInfo.url, fileInfo.mime);
  } catch (error) {
    // 缓存的直链可能已经过期，失效后重新获取一次。
    invalidateDownloadInfo(client115, pickCode);
    const refreshed = await resolveDownloadInfo(client115, pickCode);
    return proxyUpstream(c, client115, refreshed.url, refreshed.mime);
  }
}

export const getRandomVideo: Handler<Pan115Env> = async (c) => {
  const pickCode = c.req.query('pickCode')?.trim();
  const excluded = parseExcludedPickCodes([
    ...(c.req.queries('exclude') ?? []),
    ...(c.req.query('exclude')?.split(',') ?? []),
  ]);

  try {
    let video: ReturnType<typeof getFileByPickCode>;

    if (pickCode) {
      video = getFileByPickCode('AVI', pickCode);
    } else if (excluded.length) {
      const count = getAvailableFileCount('AVI', excluded);
      video = count ? getAvailableFileByIndex('AVI', randomInt(0, count - 1), excluded) : undefined;
    } else {
      const count = getFileCount('AVI');
      video = count ? getFileByIndex('AVI', randomInt(0, count - 1)) : undefined;
    }

    if (!video) {
      return c.json(fail('noCachedVideo', ErrorCode.ResourceNotFound), 404);
    }

    const client115 = createClient115(c);
    const fileInfo = await resolveDownloadInfo(client115, video.pc_code);
    if (!pickCode) {
      incrementDailyStatistic(RANDOM_VIDEO_ACCESS_METRIC, formatLocalDate());
    }

    if (c.req.query('mode') === 'json') {
      return c.json(
        success({
          pickCode: video.pc_code,
          fileId: fileInfo.file_id,
          pid: video.cid ?? null,
          name: fileInfo.file_name || video.name,
          mime: fileInfo.mime,
          sizeBytes: fileInfo.file_size || video.size_bytes,
          url: `${VIDEO_STREAM_PATH}?pickCode=${encodeURIComponent(video.pc_code)}`,
        }),
      );
    }

    return await proxyResolvedVideo(c, client115, video.pc_code, fileInfo);
  } catch (error) {
    c.get('logger').error({ err: error, pickCode }, 'random 115 video failed');
    return c.json(fail('download115FileFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const getVideoStream: Handler<Pan115Env> = async (c) => {
  const pickCode = c.req.param('pickCode')?.trim() ?? '';
  if (!pickCode) {
    return c.json(fail('pickCodeRequired', ErrorCode.ValidationFailed), 400);
  }

  try {
    const client115 = createClient115(c);
    const fileInfo = await resolveDownloadInfo(client115, pickCode);
    return await proxyResolvedVideo(c, client115, pickCode, fileInfo);
  } catch (error) {
    c.get('logger').error({ err: error, pickCode }, '115 video stream failed');
    return c.json(fail('download115FileFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const cacheVideoFileIdInDB = createCacheHandler(
  'AVI',
  VIDEO_CACHE_LOCK_KEY,
  'videoCacheRunning',
);

export const clearVideosHandler = createClearHandler(
  'AVI',
  VIDEO_CACHE_LOCK_KEY,
  'videoCacheRunning',
);
