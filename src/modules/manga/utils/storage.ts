import { createHash, randomUUID } from 'node:crypto';
import { lstatSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { lookup } from 'mime-types';

import { DATA_DIRECTORY } from '../../../libs/db/index.js';

export const MANGA_DOWNLOADS_DIRECTORY = path.join(DATA_DIRECTORY, 'downloads', 'manga');

export function sanitizeMangaPathSegment(value: string, fallback = '未命名'): string {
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

function resolveMangaDownloadPath(relativePath: string): string | null {
  const normalized = relativePath.trim().replaceAll('\\', '/');
  if (!normalized || path.isAbsolute(normalized)) return null;
  const absolute = path.resolve(DATA_DIRECTORY, normalized);
  const relative = path.relative(MANGA_DOWNLOADS_DIRECTORY, absolute);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return absolute;
}

export function buildMangaSeriesDirectory(options: {
  date: Date;
  title: string;
  seriesId: string;
}): string {
  const year = String(options.date.getUTCFullYear()).padStart(4, '0');
  const month = String(options.date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(options.date.getUTCDate()).padStart(2, '0');
  const seriesFolder = sanitizeMangaPathSegment(
    options.title,
    `series-${sanitizeMangaPathSegment(options.seriesId, 'unknown')}`,
  );
  return ['downloads', 'manga', year, month, day, seriesFolder].join('/');
}

export function buildMangaChapterPath(
  seriesDirectory: string,
  chapterIndex: number,
  chapterTitle?: string,
): string {
  const index = String(Math.max(1, chapterIndex)).padStart(3, '0');
  const cleanedTitle = chapterTitle ? sanitizeMangaPathSegment(chapterTitle, '').slice(0, 80) : '';
  const suffix = cleanedTitle && !/^\d+$/.test(cleanedTitle) ? `-${cleanedTitle}` : '';
  return `${seriesDirectory}/${index}${suffix}.cbz`;
}

export function buildMangaCoverPath(seriesDirectory: string): string {
  return `${seriesDirectory}/cover.jpg`;
}

export function buildMangaSeriesJsonPath(seriesDirectory: string): string {
  return `${seriesDirectory}/series.json`;
}

export function resolveMangaLocalFilePath(relativePath: string): string | null {
  return resolveMangaDownloadPath(relativePath);
}

export function mangaLocalFileExists(relativePath: string): boolean {
  const absolute = resolveMangaDownloadPath(relativePath);
  if (!absolute) return false;
  try {
    return lstatSync(absolute).isFile();
  } catch {
    return false;
  }
}

export async function writeMangaLocalFile(relativePath: string, data: Buffer): Promise<void> {
  const absolute = resolveMangaDownloadPath(relativePath);
  if (!absolute) throw new Error('invalid manga local path');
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

export async function removeMangaLocalFile(relativePath: string): Promise<boolean> {
  const absolute = resolveMangaDownloadPath(relativePath);
  if (!absolute) return false;
  try {
    await rm(absolute, { force: true });
    return true;
  } catch {
    return false;
  }
}

export async function removeMangaLocalDirectory(relativePath: string): Promise<boolean> {
  const absolute = resolveMangaDownloadPath(relativePath);
  if (!absolute) return false;
  try {
    await rm(absolute, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}

export async function moveMangaLocalFile(
  fromRelativePath: string,
  toRelativePath: string,
): Promise<boolean> {
  const from = resolveMangaDownloadPath(fromRelativePath);
  const to = resolveMangaDownloadPath(toRelativePath);
  if (!from || !to) return false;
  if (from === to) return true;
  try {
    await mkdir(path.dirname(to), { recursive: true, mode: 0o700 });
    await rename(from, to);
    return true;
  } catch {
    return false;
  }
}

export async function readMangaLocalFile(relativePath: string): Promise<Buffer | null> {
  const absolute = resolveMangaDownloadPath(relativePath);
  if (!absolute) return null;
  try {
    const stat = lstatSync(absolute);
    if (!stat.isFile()) return null;
    return await readFile(absolute);
  } catch {
    return null;
  }
}

export async function readMangaLocalImage(
  relativePath: string,
): Promise<{ data: Uint8Array; contentType: string } | null> {
  const absolute = resolveMangaDownloadPath(relativePath);
  if (!absolute) return null;
  try {
    const stat = lstatSync(absolute);
    if (!stat.isFile()) return null;
    return {
      data: new Uint8Array(await readFile(absolute)),
      contentType: lookup(absolute) || 'image/jpeg',
    };
  } catch {
    return null;
  }
}

export function sha256Hex(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}
