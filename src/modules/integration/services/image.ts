import { createHash } from 'node:crypto';

import { DEFAULT_USER_AGENT } from '../providers/http.js';
import { findPicProvider } from '../providers/index.js';
import { updateExternalFileLocalState } from '../repositories/external-files.js';
import type { CachedPicRow } from '../repositories/external-files.js';
import {
  buildRelativeDownloadPath,
  extensionFromImage,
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

const IMAGE_REQUEST_TIMEOUT_MS = 15_000;
const IMAGE_RETRY_ATTEMPTS = 2;
const IMAGE_RETRY_DELAY_MS = 300;

type ImageFetchResult =
  | { ok: true; body: NonNullable<Response['body']>; contentType: string }
  | { ok: false; status: number };

export class ExternalImageFetchError extends Error {
  readonly status: number;

  constructor(providerKey: string, status: number) {
    super(`image fetch failed (${providerKey}): ${status}`);
    this.name = 'ExternalImageFetchError';
    this.status = status;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestImage(
  url: string,
  headers: Record<string, string>,
): Promise<ImageFetchResult> {
  const upstream = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(IMAGE_REQUEST_TIMEOUT_MS),
  });
  if (!upstream.ok || !upstream.body) {
    return { ok: false, status: upstream.status };
  }
  return {
    ok: true,
    body: upstream.body,
    contentType: upstream.headers.get('content-type') ?? 'image/jpeg',
  };
}

async function requestImageWithRetry(
  url: string,
  headers: Record<string, string>,
): Promise<ImageFetchResult> {
  let lastResult: ImageFetchResult | null = null;
  let lastError: unknown;
  for (let attempt = 1; attempt <= IMAGE_RETRY_ATTEMPTS; attempt += 1) {
    try {
      const result = await requestImage(url, headers);
      if (result.ok || (result.status < 500 && result.status !== 429)) return result;
      lastResult = result;
    } catch (error) {
      lastError = error;
    }
    if (attempt < IMAGE_RETRY_ATTEMPTS) await sleep(IMAGE_RETRY_DELAY_MS);
  }
  if (lastResult) return lastResult;
  throw lastError instanceof Error ? lastError : new Error('image fetch failed');
}

function mergeImageHeaders(
  base: Record<string, string>,
  overrides: Readonly<Record<string, string | null>> | undefined,
): Record<string, string> {
  const result = { ...base };
  for (const [name, value] of Object.entries(overrides ?? {})) {
    const lowerName = name.toLowerCase();
    for (const key of Object.keys(result)) {
      if (key.toLowerCase() === lowerName) delete result[key];
    }
    if (value !== null) result[name] = value;
  }
  return result;
}

export async function fetchProviderImageBySource(
  providerKey: string,
  url: string,
): Promise<{ body: NonNullable<Response['body']>; contentType: string }> {
  const provider = findPicProvider(providerKey);
  const baseHeaders = mergeImageHeaders(IMAGE_REQUEST_HEADERS, provider?.imageHeaders);
  const headerVariants = provider?.referer
    ? [mergeImageHeaders(baseHeaders, { Referer: provider.referer }), baseHeaders]
    : [baseHeaders];
  let lastError: unknown;

  for (const headers of headerVariants) {
    try {
      const result = await requestImageWithRetry(url, headers);
      if (result.ok) return { body: result.body, contentType: result.contentType };
      lastError = new ExternalImageFetchError(providerKey, result.status);
    } catch (error) {
      lastError = error;
    }
    if (lastError instanceof ExternalImageFetchError && lastError.status !== 403) break;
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
): Promise<CachedPicRow> {
  if (!contentType.toLowerCase().startsWith('image/')) {
    throw new Error(`invalid content type: ${contentType}`);
  }
  if (!bytes.length) throw new Error('empty file');

  const localPath = localPathForRow(row, contentType);
  const buffer = Buffer.from(bytes);
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  const downloadedAt = new Date();
  await writeDownloadFile(localPath, buffer);
  updateExternalFileLocalState(row.id, {
    downloadStatus: 'done',
    localPath,
    downloadError: '',
    mimeType: contentType,
    fileSize: buffer.length,
    sha256,
    downloadedAt,
  });
  return {
    ...row,
    downloadStatus: 'done',
    localPath,
    downloadError: '',
    mimeType: contentType,
    fileSize: buffer.length,
    sha256,
    downloadedAt,
  };
}
