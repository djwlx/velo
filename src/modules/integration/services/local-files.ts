import { randomUUID } from 'node:crypto';
import { createReadStream, lstatSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

import { lookup } from 'mime-types';

import { DATA_DIRECTORY } from '../../../libs/db/index.js';

export const DOWNLOADS_DIRECTORY = path.join(DATA_DIRECTORY, 'downloads');

const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']);
const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

export function resolveLocalDownloadPath(localPath: string): string | null {
  const normalized = localPath.trim().replaceAll('\\', '/');
  if (!normalized || path.isAbsolute(normalized)) return null;
  const absolute = path.resolve(DATA_DIRECTORY, normalized);
  const relative = path.relative(DOWNLOADS_DIRECTORY, absolute);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return absolute;
}

export function localFileExists(localPath: string): boolean {
  const absolute = resolveLocalDownloadPath(localPath);
  if (!absolute) return false;
  try {
    return lstatSync(absolute).isFile();
  } catch {
    return false;
  }
}

export async function readLocalImageBytes(
  localPath: string,
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const absolute = resolveLocalDownloadPath(localPath);
  if (!absolute) return null;
  try {
    const stat = lstatSync(absolute);
    if (!stat.isFile()) return null;
    return {
      bytes: new Uint8Array(await readFile(absolute)),
      contentType: lookup(absolute) || 'image/jpeg',
    };
  } catch {
    return null;
  }
}

export async function readLocalImage(
  localPath: string,
  signal?: AbortSignal,
): Promise<{ body: NonNullable<Response['body']>; contentType: string } | null> {
  const absolute = resolveLocalDownloadPath(localPath);
  if (!absolute) return null;
  try {
    const stat = lstatSync(absolute);
    if (!stat.isFile()) return null;
    const body = Readable.toWeb(
      createReadStream(absolute, signal ? { signal } : undefined),
    ) as unknown as NonNullable<Response['body']>;
    return { body, contentType: lookup(absolute) || 'image/jpeg' };
  } catch {
    return null;
  }
}

export function sanitizePathSegment(value: string, fallback = '未命名'): string {
  const cleaned = value
    // oxlint-disable-next-line no-control-regex -- 过滤文件系统非法控制字符。
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
    .slice(0, 120);
  const safe = cleaned || fallback;
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(safe) ? `_${safe}` : safe;
}

export function extensionFromImage(remoteUrl: string | null, contentType: string | null): string {
  if (remoteUrl) {
    try {
      const pathname = new URL(remoteUrl).pathname;
      const extension = pathname.split('.').pop()?.toLowerCase() ?? '';
      if (ALLOWED_EXTENSIONS.has(extension)) return extension;
    } catch {
      // 域名解析失败时按 Content-Type 推断扩展名。
    }
  }
  const mime = contentType?.split(';')[0]?.trim().toLowerCase() ?? '';
  return MIME_EXTENSIONS[mime] ?? 'jpg';
}

export function buildRelativeDownloadPath(options: {
  date: Date;
  collectionTitle: string;
  seriesId: string;
  position: number;
  extension: string;
}): string {
  const year = String(options.date.getUTCFullYear()).padStart(4, '0');
  const month = String(options.date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(options.date.getUTCDate()).padStart(2, '0');
  const collection = sanitizePathSegment(
    options.collectionTitle,
    `series-${sanitizePathSegment(options.seriesId, 'unknown')}`,
  );
  const fileName = `${String(options.position + 1).padStart(3, '0')}.${options.extension}`;
  return ['downloads', 'image', year, month, day, collection, fileName].join('/');
}

export async function writeDownloadFile(relativePath: string, data: Buffer): Promise<void> {
  const absolute = resolveLocalDownloadPath(relativePath);
  if (!absolute) throw new Error('invalid local download path');
  const directory = path.dirname(absolute);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temporaryPath = path.join(
    directory,
    `.${path.basename(absolute)}.${process.pid}.${randomUUID()}.tmp`,
  );
  try {
    await writeFile(temporaryPath, data, { mode: 0o600 });
    await rename(temporaryPath, absolute);
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
    throw error;
  }
}
