import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

import sharp from 'sharp';

import { rootLogger } from '../../../libs/logger.js';
import {
  deleteMangaAssociationsByLocalSeries,
  deleteMangaRowById,
  listAllLocalMangaRows,
  listMangaRowsByLocalSeries,
  upsertLocalMangaChapter,
} from '../repositories/library.js';
import type { MangaRow } from '../schema.js';
import { readCbzComicInfo } from '../utils/cbz.js';
import { listChapterImageNames, readChapterImage } from '../utils/chapter-content.js';
import { parseComicInfoXml, parseSeriesJson } from '../utils/metadata-files.js';
import { getMangaLibraryRoots } from '../utils/roots.js';
import {
  buildMangaGeneratedCoverPath,
  mangaLocalEntryExists,
  removeMangaLocalFile,
  statMangaLocalEntry,
  writeMangaLocalFile,
} from '../utils/storage.js';

const NATURAL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const CHAPTER_ARCHIVE = /\.(?:cbz|zip)$/i;
const SKIPPED_DIRECTORY = /^(?:\.|@eaDir$|__MACOSX$|#recycle$)/i;

export type MangaLibraryScanResult = {
  roots: number;
  seriesCount: number;
  chapterCount: number;
  addedChapters: number;
  updatedChapters: number;
  removedChapters: number;
  errors: Array<{ path: string; message: string }>;
};

type ChapterCandidate = {
  chapterId: string;
  localPath: string;
  fallbackTitle: string;
  kind: 'file' | 'directory';
};

function parseStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function parseMetadata(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function buildLocalSeriesId(seriesDirectory: string): string {
  const digest = createHash('sha256').update(seriesDirectory).digest('hex').slice(0, 24);
  return `local:${digest}`;
}

async function directoryContainsImage(directory: string): Promise<boolean> {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      if (entry.isFile() && /\.(?:jpe?g|png|webp|gif|avif|bmp)$/i.test(entry.name)) {
        return true;
      }
      if (entry.isDirectory()) {
        if (await directoryContainsImage(path.join(directory, entry.name))) return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

async function discoverChapters(seriesDirectory: string): Promise<ChapterCandidate[]> {
  const entries = await readdir(seriesDirectory, { withFileTypes: true });
  const candidates: ChapterCandidate[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const absolute = path.join(seriesDirectory, entry.name);
    if (entry.isFile() && CHAPTER_ARCHIVE.test(entry.name)) {
      candidates.push({
        chapterId: entry.name,
        localPath: absolute,
        fallbackTitle: entry.name.replace(/\.(?:cbz|zip)$/i, ''),
        kind: 'file',
      });
    } else if (entry.isDirectory() && !SKIPPED_DIRECTORY.test(entry.name)) {
      if (await directoryContainsImage(absolute)) {
        candidates.push({
          chapterId: entry.name,
          localPath: absolute,
          fallbackTitle: entry.name,
          kind: 'directory',
        });
      }
    }
  }
  if (!candidates.length && (await directoryContainsImage(seriesDirectory))) {
    candidates.push({
      chapterId: '.',
      localPath: seriesDirectory,
      fallbackTitle: path.basename(seriesDirectory),
      kind: 'directory',
    });
  }
  candidates.sort((a, b) => NATURAL_COLLATOR.compare(a.chapterId, b.chapterId));
  return candidates;
}

async function findSeriesCover(seriesDirectory: string): Promise<string | null> {
  try {
    const entries = await readdir(seriesDirectory, { withFileTypes: true });
    const cover = entries.find(
      (entry) => entry.isFile() && /^cover\.(?:jpe?g|png|webp)$/i.test(entry.name),
    );
    if (cover) return path.join(seriesDirectory, cover.name);
  } catch {
    // ignore cover discovery errors
  }
  return null;
}

async function readFolderComicInfo(directory: string): Promise<string | null> {
  try {
    return await readFile(path.join(directory, 'ComicInfo.xml'), 'utf8');
  } catch {
    return null;
  }
}

function removeLocalRows(rows: readonly MangaRow[]): number {
  if (!rows.length) return 0;
  const affected = new Set<string>();
  for (const row of rows) {
    deleteMangaRowById(row.id);
    affected.add(row.localSeriesId);
  }
  for (const localSeriesId of affected) {
    if (!listMangaRowsByLocalSeries(localSeriesId).length) {
      deleteMangaAssociationsByLocalSeries(localSeriesId);
    }
  }
  return rows.length;
}

type SeriesScanStats = {
  chapters: number;
  added: number;
  updated: number;
  removed: number;
};

async function scanLocalSeries(seriesDirectory: string): Promise<SeriesScanStats | null> {
  const candidates = await discoverChapters(seriesDirectory);
  if (!candidates.length) {
    // 空目录/非漫画目录：清理可能残留的本地索引。
    const localSeriesId = buildLocalSeriesId(seriesDirectory);
    const existingLocalRows = listMangaRowsByLocalSeries(localSeriesId).filter(
      (row) => row.origin === 'local' || row.provider === 'local',
    );
    removeLocalRows(existingLocalRows);
    return null;
  }

  const localSeriesId = buildLocalSeriesId(seriesDirectory);
  const existingRows = listMangaRowsByLocalSeries(localSeriesId);
  const existingLocalRows = existingRows.filter(
    (row) => row.origin === 'local' || row.provider === 'local',
  );
  const existingByChapterId = new Map(existingLocalRows.map((row) => [row.chapterId, row]));
  const canonicalExisting: MangaRow | undefined = existingRows[0];

  const seriesJsonPath = path.join(seriesDirectory, 'series.json');
  let seriesJson = null;
  try {
    const raw = await readFile(seriesJsonPath, 'utf8');
    const parsed = parseSeriesJson(raw);
    if (parsed) seriesJson = parsed;
  } catch {
    // no series.json
  }

  let firstComicInfo: ReturnType<typeof parseComicInfoXml> | null = null;
  const chapterRows: Array<{
    candidate: ChapterCandidate;
    chapterTitle: string;
    pageCount: number;
    fileSize: number | null;
    fileMtime: number | null;
    existed: boolean;
  }> = [];

  for (const candidate of candidates) {
    const info = await stat(candidate.localPath);
    const fileMtime = Math.floor(info.mtimeMs);
    const fileSize = candidate.kind === 'file' ? info.size : null;
    const existing = existingByChapterId.get(candidate.chapterId);
    if (
      existing &&
      existing.origin === 'local' &&
      existing.fileMtime === fileMtime &&
      (fileSize === null || existing.fileSize === fileSize)
    ) {
      chapterRows.push({
        candidate,
        chapterTitle: existing.chapterTitle || candidate.fallbackTitle,
        pageCount: existing.pageCount ?? 0,
        fileSize,
        fileMtime,
        existed: true,
      });
      continue;
    }
    const xml =
      candidate.kind === 'file'
        ? await readCbzComicInfo(candidate.localPath)
        : await readFolderComicInfo(candidate.localPath);
    const comicInfo = xml ? parseComicInfoXml(xml) : null;
    if (!firstComicInfo && comicInfo) firstComicInfo = comicInfo;
    const names = await listChapterImageNames(candidate.localPath);
    if (!names.length) continue;
    chapterRows.push({
      candidate,
      chapterTitle: comicInfo?.title || candidate.fallbackTitle,
      pageCount: names.length,
      fileSize,
      fileMtime,
      existed: Boolean(existing),
    });
  }

  if (!chapterRows.length) {
    removeLocalRows(existingLocalRows);
    return null;
  }

  const existingMetadata = canonicalExisting ? parseMetadata(canonicalExisting.metadata) : {};
  const existingTags = canonicalExisting ? parseStringArray(canonicalExisting.tags) : [];
  const firstParsed = firstComicInfo as ReturnType<typeof parseComicInfoXml> | null;
  const title =
    seriesJson?.title ||
    firstParsed?.series ||
    canonicalExisting?.seriesTitle ||
    path.basename(seriesDirectory);
  const description =
    seriesJson?.description || firstParsed?.summary || canonicalExisting?.description || '';
  const tags = seriesJson?.tags.length
    ? seriesJson.tags
    : firstParsed?.tags.length
      ? firstParsed.tags
      : existingTags;
  const parsedAuthors = seriesJson?.authors.length
    ? seriesJson.authors
    : firstParsed?.authors.length
      ? firstParsed.authors
      : [];
  const existingAuthors = Array.isArray(existingMetadata.authors)
    ? existingMetadata.authors.filter((value): value is string => typeof value === 'string')
    : typeof existingMetadata.author === 'string' && existingMetadata.author
      ? [existingMetadata.author]
      : [];
  const authors = parsedAuthors.length ? parsedAuthors : existingAuthors;
  const status = seriesJson?.status ?? firstParsed?.status ?? existingMetadata.status;
  const publisher = seriesJson?.publisher ?? existingMetadata.publisher;
  const metadata: Record<string, unknown> = {
    ...existingMetadata,
    ...(authors.length ? { authors, author: authors[0] } : {}),
    ...(status ? { status } : {}),
    ...(publisher ? { publisher } : {}),
  };

  let coverPath = await findSeriesCover(seriesDirectory);
  if (!coverPath) {
    const existingCover = existingLocalRows.find((row) => row.localCoverPath)?.localCoverPath;
    if (existingCover && statMangaLocalEntry(existingCover)?.isFile) {
      coverPath = existingCover;
    }
  }
  if (!coverPath) {
    for (const row of chapterRows) {
      const image = await readChapterImage(row.candidate.localPath, 0);
      if (!image) continue;
      try {
        const jpeg = await sharp(image.data)
          .rotate()
          .resize({ width: 900, height: 1350, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 85 })
          .toBuffer();
        coverPath = buildMangaGeneratedCoverPath(localSeriesId);
        await writeMangaLocalFile(coverPath, jpeg);
      } catch (error) {
        rootLogger.warn({ err: error, seriesDirectory }, 'generate local manga cover failed');
        coverPath = null;
      }
      break;
    }
  }

  const seenChapterIds = new Set<string>();
  let added = 0;
  let updated = 0;
  for (let index = 0; index < chapterRows.length; index += 1) {
    const row = chapterRows[index]!;
    seenChapterIds.add(row.candidate.chapterId);
    upsertLocalMangaChapter({
      localSeriesId,
      providerName: '本地',
      seriesId: localSeriesId,
      seriesTitle: title,
      description,
      tags,
      metadata,
      chapterId: row.candidate.chapterId,
      chapterTitle: row.chapterTitle,
      chapterIndex: index + 1,
      pageCount: row.pageCount,
      localPath: row.candidate.localPath,
      localCoverPath: coverPath,
      fileSize: row.fileSize,
      fileMtime: row.fileMtime,
    });
    if (row.existed) updated += 1;
    else added += 1;
  }
  let removed = 0;
  for (const row of existingLocalRows) {
    if (seenChapterIds.has(row.chapterId)) continue;
    deleteMangaRowById(row.id);
    removed += 1;
  }
  return { chapters: chapterRows.length, added, updated, removed };
}

function cleanupStaleLocalLibrary(result: MangaLibraryScanResult): void {
  const roots = getMangaLibraryRoots().map((root) => path.resolve(root));
  const availableRoots = new Set(
    roots.filter((root) => {
      try {
        return statSync(root).isDirectory();
      } catch {
        return false;
      }
    }),
  );
  const rows = listAllLocalMangaRows();
  const staleRows: MangaRow[] = [];
  const generatedCovers = new Set<string>();
  for (const row of rows) {
    if (!row.localPath) {
      staleRows.push(row);
      continue;
    }
    const absolutePath = path.resolve(row.localPath);
    const matchingRoot = roots.find(
      (root) => absolutePath === root || absolutePath.startsWith(`${root}${path.sep}`),
    );
    // 目录未配置或暂时不可用（例如挂载盘掉线）时保留索引，避免丢失来源关联。
    if (!matchingRoot || !availableRoots.has(matchingRoot)) continue;
    if (mangaLocalEntryExists(row.localPath)) continue;
    staleRows.push(row);
    if (row.localCoverPath?.startsWith('downloads/manga/.covers/')) {
      generatedCovers.add(row.localCoverPath);
    }
  }
  if (!staleRows.length) return;
  result.removedChapters += removeLocalRows(staleRows);
  for (const cover of generatedCovers) {
    void removeMangaLocalFile(cover);
  }
}

export async function scanMangaLibrary(): Promise<MangaLibraryScanResult> {
  const roots = getMangaLibraryRoots();
  const result: MangaLibraryScanResult = {
    roots: roots.length,
    seriesCount: 0,
    chapterCount: 0,
    addedChapters: 0,
    updatedChapters: 0,
    removedChapters: 0,
    errors: [],
  };
  for (const root of roots) {
    let entries;
    try {
      entries = await readdir(root, { withFileTypes: true });
    } catch (error) {
      result.errors.push({
        path: root,
        message: error instanceof Error ? error.message : '无法读取目录',
      });
      continue;
    }
    const subdirectories = entries
      .filter((entry) => entry.isDirectory() && !SKIPPED_DIRECTORY.test(entry.name))
      .map((entry) => path.join(root, entry.name));
    const rootLooksLikeSeries = entries.some(
      (entry) =>
        entry.isFile() &&
        (CHAPTER_ARCHIVE.test(entry.name) ||
          /^(?:series\.json|ComicInfo\.xml|cover\.(?:jpe?g|png|webp))$/i.test(entry.name)),
    );
    // 根目录本身也可能是单个系列目录。
    const seriesDirectories = rootLooksLikeSeries ? [root] : subdirectories;
    for (const seriesDirectory of seriesDirectories) {
      try {
        const stats = await scanLocalSeries(seriesDirectory);
        if (!stats) continue;
        result.seriesCount += 1;
        result.chapterCount += stats.chapters;
        result.addedChapters += stats.added;
        result.updatedChapters += stats.updated;
        result.removedChapters += stats.removed;
      } catch (error) {
        rootLogger.warn({ err: error, seriesDirectory }, 'scan local manga series failed');
        result.errors.push({
          path: seriesDirectory,
          message: error instanceof Error ? error.message : '扫描失败',
        });
      }
    }
  }
  cleanupStaleLocalLibrary(result);
  return result;
}
