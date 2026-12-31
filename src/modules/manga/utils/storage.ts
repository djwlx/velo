import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, statSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { lookup } from 'mime-types';

import { DATA_DIRECTORY } from '../../../libs/db/index.js';
import { getMangaLibraryRoots } from './roots.js';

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

function isWithinDirectory(parent: string, child: string): boolean {
  const relative = path.relative(parent, child);
  return Boolean(relative) && !relative.startsWith('..') && !path.isAbsolute(relative);
}

function resolveMangaDownloadPath(relativePath: string): string | null {
  const normalized = relativePath.trim().replaceAll('\\', '/');
  if (!normalized || path.isAbsolute(normalized)) return null;
  const absolute = path.resolve(DATA_DIRECTORY, normalized);
  if (!isWithinDirectory(MANGA_DOWNLOADS_DIRECTORY, absolute)) return null;
  return absolute;
}

function resolveMangaLibraryRootPath(absolutePath: string): string | null {
  const normalized = absolutePath.trim().replaceAll('\\', '/');
  if (!normalized || !path.isAbsolute(normalized)) return null;
  const absolute = path.resolve(normalized);
  const roots = getMangaLibraryRoots().map((root) => path.resolve(root));
  for (const root of roots) {
    const relative = path.relative(root, absolute);
    if (relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))) {
      return absolute;
    }
  }
  return null;
}

export function isMangaLocalPathInConfiguredRoots(pathValue: string): boolean {
  const normalized = pathValue.trim().replaceAll('\\', '/');
  if (!normalized || !path.isAbsolute(normalized)) return false;
  return resolveMangaLibraryRootPath(normalized) !== null;
}

/** 解析漫画文件路径：托管下载文件（相对 data）或配置过的本地目录内文件（绝对路径）。 */
export function resolveMangaStoredPath(value: string): string | null {
  const normalized = value.trim().replaceAll('\\', '/');
  if (!normalized) return null;
  if (path.isAbsolute(normalized)) return resolveMangaLibraryRootPath(normalized);
  return resolveMangaDownloadPath(normalized);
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

function formatMangaChapterNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  const text = String(safe);
  if (!text.includes('.')) return text.padStart(3, '0');
  const [integerPart = '0', decimalPart = ''] = text.split('.');
  return `${integerPart.padStart(3, '0')}.${decimalPart}`;
}

export function buildMangaChapterPath(
  seriesDirectory: string,
  chapterIndex: number,
  chapterTitle?: string,
): string {
  const index = formatMangaChapterNumber(chapterIndex);
  const cleanedTitle = chapterTitle ? sanitizeMangaPathSegment(chapterTitle, '').slice(0, 80) : '';
  const suffix = cleanedTitle && !/^\d+$/.test(cleanedTitle) ? ` - ${cleanedTitle}` : '';
  return `${seriesDirectory}/${index}${suffix}.cbz`;
}

export function buildMangaCoverPath(seriesDirectory: string): string {
  return `${seriesDirectory}/cover.jpg`;
}

export function buildMangaSeriesJsonPath(seriesDirectory: string): string {
  return `${seriesDirectory}/series.json`;
}

export function buildMangaGeneratedCoverPath(localSeriesId: string): string {
  const safe = sanitizeMangaPathSegment(localSeriesId, 'cover');
  return `downloads/manga/.covers/${safe}.jpg`;
}

export function resolveMangaLocalFilePath(pathValue: string): string | null {
  return resolveMangaStoredPath(pathValue);
}

export function mangaLocalFileExists(pathValue: string): boolean {
  const absolute = resolveMangaStoredPath(pathValue);
  if (!absolute) return false;
  try {
    return lstatSync(absolute).isFile();
  } catch {
    return false;
  }
}

export function mangaLocalEntryExists(pathValue: string): boolean {
  const absolute = resolveMangaStoredPath(pathValue);
  if (!absolute) return false;
  try {
    const stat = statSync(absolute);
    return stat.isFile() || stat.isDirectory();
  } catch {
    return false;
  }
}

export function statMangaLocalEntry(
  pathValue: string,
): { isFile: boolean; isDirectory: boolean; size: number; mtimeMs: number } | null {
  const absolute = resolveMangaStoredPath(pathValue);
  if (!absolute) return null;
  try {
    const stat = statSync(absolute);
    if (!stat.isFile() && !stat.isDirectory()) return null;
    return {
      isFile: stat.isFile(),
      isDirectory: stat.isDirectory(),
      size: stat.size,
      mtimeMs: stat.mtimeMs,
    };
  } catch {
    return null;
  }
}

export async function writeMangaLocalFile(pathValue: string, data: Buffer): Promise<void> {
  const absolute = resolveMangaStoredPath(pathValue);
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

export async function removeMangaLocalFile(pathValue: string): Promise<boolean> {
  const absolute = resolveMangaStoredPath(pathValue);
  if (!absolute) return false;
  try {
    await rm(absolute, { force: true });
    return true;
  } catch {
    return false;
  }
}

export async function removeMangaLocalDirectory(pathValue: string): Promise<boolean> {
  const absolute = resolveMangaStoredPath(pathValue);
  if (!absolute) return false;
  try {
    await rm(absolute, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}

export async function moveMangaLocalFile(fromPath: string, toPath: string): Promise<boolean> {
  const from = resolveMangaStoredPath(fromPath);
  const to = resolveMangaStoredPath(toPath);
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

export async function readMangaLocalFile(pathValue: string): Promise<Buffer | null> {
  const absolute = resolveMangaStoredPath(pathValue);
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
  pathValue: string,
): Promise<{ data: Uint8Array; contentType: string } | null> {
  const absolute = resolveMangaStoredPath(pathValue);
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

export function resolveMangaAbsolutePath(pathValue: string): string | null {
  return resolveMangaStoredPath(pathValue);
}

export function sha256Hex(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}
