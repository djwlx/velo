import { createHash } from 'node:crypto';

import { rootLogger } from '../../../libs/logger.js';
import { DEFAULT_USER_AGENT } from '../providers/http.js';
import { findPicProvider } from '../providers/index.js';
import { updateExternalFileLocalState } from '../repositories/external-files.js';
import type { CachedPicRow } from '../repositories/external-files.js';
import {
  buildRelativeDownloadPath,
  extensionFromImage,
  localFileExists,
  readLocalImage,
  resolveLocalDownloadPath,
  writeDownloadFile,
} from './local-files.js';

const IMAGE_REQUEST_HEADERS: Record<string, string> = {
  Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
  'Sec-Fetch-Dest': 'image',
  'Sec-Fetch-Mode': 'no-cors',
  'Sec-Fetch-Site': 'cross-site',
  'User-Agent': DEFAULT_USER_AGENT,
};

type ImageFetchResult =
  | { ok: true; body: NonNullable<Response['body']>; contentType: string }
  | { ok: false; status: number };

export type FetchedExternalImage = {
  body: NonNullable<Response['body']>;
  contentType: string;
  fromLocal: boolean;
};

const IMAGE_REQUEST_TIMEOUT_MS = 15_000;
const IMAGE_RETRY_ATTEMPTS = 2;
const IMAGE_RETRY_DELAY_MS = 300;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestImage(
  url: string,
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<ImageFetchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMAGE_REQUEST_TIMEOUT_MS);
  const abort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', abort, { once: true });
  }

  try {
    const upstream = await fetch(url, {
      headers,
      signal: controller.signal,
    });
    if (!upstream.ok || !upstream.body) {
      return { ok: false, status: upstream.status };
    }
    return {
      ok: true,
      body: upstream.body,
      contentType: upstream.headers.get('content-type') ?? 'image/jpeg',
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (controller.signal.aborted) {
      throw new Error(`image fetch timed out: ${url}`, { cause: error });
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

async function requestImageWithRetry(
  url: string,
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<ImageFetchResult> {
  let lastResult: ImageFetchResult | null = null;
  let lastError: unknown;
  for (let attempt = 1; attempt <= IMAGE_RETRY_ATTEMPTS; attempt += 1) {
    try {
      const result = await requestImage(url, headers, signal);
      if (result.ok || (result.status < 500 && result.status !== 429)) return result;
      lastResult = result;
    } catch (error) {
      if (signal?.aborted) throw error;
      lastError = error;
    }
    if (attempt < IMAGE_RETRY_ATTEMPTS) await sleep(IMAGE_RETRY_DELAY_MS);
  }
  if (lastResult) return lastResult;
  throw lastError instanceof Error ? lastError : new Error('image fetch failed');
}

export async function fetchProviderImageBySource(
  providerKey: string,
  url: string,
  signal?: AbortSignal,
): Promise<{ body: NonNullable<Response['body']>; contentType: string }> {
  const provider = findPicProvider(providerKey);
  const headerVariants = provider?.referer
    ? [{ ...IMAGE_REQUEST_HEADERS, Referer: provider.referer }, IMAGE_REQUEST_HEADERS]
    : [IMAGE_REQUEST_HEADERS];
  let lastError: unknown;

  for (const headers of headerVariants) {
    try {
      const result = await requestImageWithRetry(url, headers, signal);
      if (result.ok) return { body: result.body, contentType: result.contentType };
      if (result.status === 403) {
        lastError = new Error(`image fetch failed (${providerKey}): ${result.status}`);
        continue;
      }
      throw new Error(`image fetch failed (${providerKey}): ${result.status}`);
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error instanceof Error && error.message.startsWith('image fetch failed')) {
        throw error;
      }
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`image fetch failed (${providerKey})`);
}

function localPathForRow(row: CachedPicRow, contentType: string): string {
  const existing = row.localPath?.trim();
  if (existing && resolveLocalDownloadPath(existing)) return existing;
  const extension = extensionFromImage(row.remoteUrl, contentType);
  return buildRelativeDownloadPath({
    date: row.publishedAt ?? row.createdAt,
    collectionTitle: row.title.trim(),
    seriesId: row.seriesId,
    position: row.position,
    extension,
  });
}

export async function saveExternalImageBytes(
  row: CachedPicRow,
  bytes: Uint8Array,
  contentType: string,
): Promise<void> {
  if (!contentType.toLowerCase().startsWith('image/')) {
    throw new Error(`invalid content type: ${contentType}`);
  }
  if (!bytes.length) throw new Error('empty file');

  const localPath = localPathForRow(row, contentType);
  const buffer = Buffer.from(bytes);
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  await writeDownloadFile(localPath, buffer);
  updateExternalFileLocalState(row.id, {
    downloadStatus: 'done',
    localPath,
    downloadError: '',
    mimeType: contentType,
    fileSize: buffer.length,
    sha256,
    downloadedAt: new Date(),
  });
}

export async function saveExternalImageBody(
  row: CachedPicRow,
  body: ReadableStream<Uint8Array>,
  contentType: string,
): Promise<void> {
  const bytes = new Uint8Array(await new Response(body).arrayBuffer());
  await saveExternalImageBytes(row, bytes, contentType);
}

export async function fetchExternalRowImage(
  row: CachedPicRow,
  signal?: AbortSignal,
): Promise<FetchedExternalImage> {
  if (row.localPath) {
    const local = await readLocalImage(row.localPath, signal);
    if (local) return { ...local, fromLocal: true };
  }
  const remoteUrl = row.remoteUrl?.trim();
  if (!remoteUrl) throw new Error('缺少远程链接');
  const remote = await fetchProviderImageBySource(row.source, remoteUrl, signal);
  return { ...remote, fromLocal: false };
}

export async function ensureExternalRowLocal(
  row: CachedPicRow,
  signal?: AbortSignal,
): Promise<CachedPicRow> {
  if (row.localPath && localFileExists(row.localPath)) return row;
  const remoteUrl = row.remoteUrl?.trim();
  if (!remoteUrl) throw new Error('缺少远程链接');
  const image = await fetchProviderImageBySource(row.source, remoteUrl, signal);
  const bytes = new Uint8Array(await new Response(image.body).arrayBuffer());
  if (!bytes.length) throw new Error('empty file');
  const localPath = localPathForRow(row, image.contentType);
  await saveExternalImageBytes(row, bytes, image.contentType);
  return {
    ...row,
    downloadStatus: 'done',
    localPath,
    mimeType: image.contentType,
    fileSize: bytes.length,
    downloadedAt: new Date(),
  };
}

const pendingImageSaves = new Map<number, Promise<void>>();

export function saveExternalImageBodyAsync(
  row: CachedPicRow,
  body: ReadableStream<Uint8Array>,
  contentType: string,
): void {
  // 同一张图片可能被并发请求（多标签页、预览与缩略图同时加载），只保留一个落盘任务。
  if (pendingImageSaves.has(row.id)) {
    void body.cancel().catch(() => undefined);
    return;
  }
  const task = saveExternalImageBody(row, body, contentType)
    .catch((error) => {
      rootLogger.error({ err: error, fileId: row.id }, 'save external image to local failed');
    })
    .finally(() => {
      pendingImageSaves.delete(row.id);
    });
  pendingImageSaves.set(row.id, task);
}
