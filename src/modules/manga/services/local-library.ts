import { createHash } from 'node:crypto';
import type { Dirent } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { ErrorCode } from '@velo/shared';
import { lookup } from 'mime-types';
import sharp from 'sharp';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import type {
  MangaLibraryChapter,
  MangaLibraryChapterComicInfo,
  MangaLibraryFilter,
  MangaLibraryListResult,
  MangaLibrarySeries,
  MangaLibrarySeriesDetail,
  MangaLibraryStructure,
  MangaLibraryStructureChapter,
  MangaLibraryStructureEntry,
} from '../types.js';
import { readCbzComicInfo, replaceCbzComicInfo, updateCbzComicInfo } from '../utils/cbz.js';
import { listChapterImageNames, readChapterImage } from '../utils/chapter-content.js';
import { composeComicInfo, composeSeriesJson } from '../utils/compose.js';
import type { MangaComposedMetadata } from '../utils/compose.js';
import { parseComicInfoXml, parseSeriesJson } from '../utils/metadata-files.js';
import { getMangaLibraryRoots } from '../utils/roots.js';
import { buildMangaChapterPath, sanitizeMangaPathSegment } from '../utils/storage.js';

const NATURAL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const CHAPTER_ARCHIVE = /\.(?:cbz|zip)$/i;
const COVER_FILE = /^cover\.(?:jpe?g|png|webp|tbn)$/i;
const SERIES_JSON_FILE = /^series\.json$/i;
const IMAGE_FILE = /\.(?:jpe?g|png|webp|gif|avif|bmp)$/i;
const SKIPPED_DIRECTORY = /^(?:\.|@eaDir$|__MACOSX$|#recycle$)/i;

const ROLE_ORDER: Record<MangaLibraryStructureEntry['role'], number> = {
  seriesJson: 0,
  cover: 1,
  chapter: 2,
  other: 3,
};

type ChapterCandidate = {
  absolutePath: string;
  relativePath: string;
  fallbackTitle: string;
  kind: 'file' | 'directory';
};

type DiscoveredChapter = ChapterCandidate & {
  id: number;
  title: string;
  index: number;
  pageCount: number;
  fileSize?: number;
  mtimeMs: number;
  comicInfo: MangaLibraryChapterComicInfo;
  importedComicInfo: ReturnType<typeof parseComicInfoXml> | null;
};

type ChapterLocator = {
  id: number;
  seriesId: string;
  seriesDirectory: string;
  absolutePath: string;
  relativePath: string;
  fallbackTitle: string;
  kind: 'file' | 'directory';
};

let locatorCache: { expiresAt: number; map: Map<number, ChapterLocator> } | null = null;

function invalidateLocatorCache(): void {
  locatorCache = null;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function stableLocalSeriesId(seriesDirectory: string): string {
  return `local:${sha256(path.resolve(seriesDirectory)).slice(0, 24)}`;
}

function stableLocalChapterId(absolutePath: string): number {
  const parsed = Number.parseInt(sha256(path.resolve(absolutePath)).slice(0, 12), 16);
  return parsed > 0 ? parsed : 1;
}

function pathBasename(directory: string): string {
  return path.basename(directory.replaceAll('\\', '/')) || directory;
}

function normalizeTags(tags: readonly string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    const tag = raw.trim();
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    result.push(tag);
  }
  return result;
}

async function directoryContainsImage(directory: string): Promise<boolean> {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      if (entry.isFile() && IMAGE_FILE.test(entry.name)) return true;
      if (entry.isDirectory() && (await directoryContainsImage(path.join(directory, entry.name)))) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

async function discoverChapterCandidates(seriesDirectory: string): Promise<ChapterCandidate[]> {
  const entries = await readdir(seriesDirectory, { withFileTypes: true });
  const candidates: ChapterCandidate[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const absolute = path.join(seriesDirectory, entry.name);
    if (entry.isFile() && CHAPTER_ARCHIVE.test(entry.name)) {
      candidates.push({
        absolutePath: absolute,
        relativePath: entry.name,
        fallbackTitle: entry.name.replace(/\.(?:cbz|zip)$/i, ''),
        kind: 'file',
      });
    } else if (entry.isDirectory() && !SKIPPED_DIRECTORY.test(entry.name)) {
      if (await directoryContainsImage(absolute)) {
        candidates.push({
          absolutePath: absolute,
          relativePath: entry.name,
          fallbackTitle: entry.name,
          kind: 'directory',
        });
      }
    }
  }
  if (!candidates.length && (await directoryContainsImage(seriesDirectory))) {
    candidates.push({
      absolutePath: seriesDirectory,
      relativePath: '.',
      fallbackTitle: pathBasename(seriesDirectory),
      kind: 'directory',
    });
  }
  candidates.sort((a, b) => NATURAL_COLLATOR.compare(a.relativePath, b.relativePath));
  return candidates;
}

function coverPriority(name: string): number {
  if (/^cover\.jpe?g$/i.test(name)) return 0;
  if (/^cover\./i.test(name)) return 1;
  return 2;
}

function findCoverEntry(
  entries: Array<{ name: string; isFile: () => boolean }>,
): string | undefined {
  return entries
    .filter((entry) => entry.isFile() && COVER_FILE.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => coverPriority(a) - coverPriority(b) || a.localeCompare(b))[0];
}

async function readSeriesJsonFile(seriesDirectory: string): Promise<{
  exists: boolean;
  parsed: ReturnType<typeof parseSeriesJson>;
}> {
  try {
    const raw = await readFile(path.join(seriesDirectory, 'series.json'), 'utf8');
    return { exists: true, parsed: parseSeriesJson(raw) };
  } catch {
    return { exists: false, parsed: null };
  }
}

function parsedToMetadata(
  parsed: NonNullable<ReturnType<typeof parseSeriesJson>>,
  titleFallback: string,
): MangaComposedMetadata {
  return {
    title: parsed.title || titleFallback,
    description: parsed.description ?? '',
    tags: parsed.tags,
    authors: parsed.authors,
    status: parsed.status ?? '',
    publisher: parsed.publisher ?? '',
  };
}

async function readChapterComicInfoRaw(
  candidate: ChapterCandidate,
): Promise<{ rawXml: string | null; parsed: ReturnType<typeof parseComicInfoXml> | null }> {
  let rawXml: string | null = null;
  try {
    if (candidate.kind === 'file') {
      rawXml = await readCbzComicInfo(candidate.absolutePath);
    } else {
      rawXml = await readFile(path.join(candidate.absolutePath, 'ComicInfo.xml'), 'utf8');
    }
  } catch {
    rawXml = null;
  }
  return { rawXml, parsed: rawXml ? parseComicInfoXml(rawXml) : null };
}

function toComicInfo(parsed: ReturnType<typeof parseComicInfoXml> | null): {
  comicInfo: MangaLibraryChapterComicInfo;
  rawXml: string | null;
} {
  if (!parsed) {
    return {
      comicInfo: { hasComicInfo: false, tags: [], authors: [] },
      rawXml: null,
    };
  }
  return {
    rawXml: null,
    comicInfo: {
      hasComicInfo: true,
      ...(parsed.series ? { series: parsed.series } : {}),
      ...(parsed.title ? { title: parsed.title } : {}),
      ...(parsed.number !== undefined ? { number: parsed.number } : {}),
      ...(parsed.summary ? { summary: parsed.summary } : {}),
      ...(parsed.publisher ? { publisher: parsed.publisher } : {}),
      ...(parsed.status ? { status: parsed.status } : {}),
      tags: parsed.tags,
      authors: parsed.authors,
    },
  };
}

async function buildSeriesSummary(
  seriesDirectory: string,
  chapterCount?: number,
): Promise<MangaLibrarySeries | null> {
  const localSeriesId = stableLocalSeriesId(seriesDirectory);
  const [entries, seriesJson] = await Promise.all([
    readdir(seriesDirectory, { withFileTypes: true }).catch(() => null),
    readSeriesJsonFile(seriesDirectory),
  ]);
  if (!entries) return null;
  const candidates = await discoverChapterCandidates(seriesDirectory).catch(() => []);
  const count = chapterCount ?? candidates.length;
  if (!count) return null;
  const coverName = findCoverEntry(entries);
  const title = seriesJson.parsed?.title || pathBasename(seriesDirectory);
  let updatedAt = 0;
  try {
    updatedAt = Math.max(updatedAt, (await stat(seriesDirectory)).mtimeMs);
  } catch {
    // ignore missing stat
  }
  if (seriesJson.parsed) {
    try {
      updatedAt = Math.max(
        updatedAt,
        (await stat(path.join(seriesDirectory, 'series.json'))).mtimeMs,
      );
    } catch {
      // ignore missing stat
    }
  }
  const metadataMissing = !seriesJson.parsed;
  const fields = seriesJson.parsed
    ? parsedToMetadata(seriesJson.parsed, title)
    : {
        title,
        description: '',
        tags: [],
        authors: [],
        status: '',
        publisher: '',
      };
  return {
    localSeriesId,
    provider: 'local',
    providerName: '本地',
    seriesId: localSeriesId,
    title: fields.title,
    seriesUrl: '',
    ...(coverName ? { localCoverPath: path.join(seriesDirectory, coverName) } : {}),
    description: fields.description,
    tags: fields.tags,
    authors: fields.authors,
    status: fields.status,
    publisher: fields.publisher,
    sources: [],
    chapterCount: count,
    localChapterCount: count,
    downloadedCount: count,
    failedCount: 0,
    lastError: '',
    metadataMissing,
    organized: Boolean(seriesJson.parsed && coverName),
    downloadedChapters: [],
    updatePending: false,
    updatedAt: Math.round(updatedAt),
  };
}

async function collectStarSeriesDirectories(starDirectory: string): Promise<string[]> {
  let categories;
  try {
    categories = await readdir(starDirectory, { withFileTypes: true });
  } catch {
    return [];
  }
  const directories: string[] = [];
  for (const category of categories) {
    if (
      !category.isDirectory() ||
      category.name.startsWith('.') ||
      SKIPPED_DIRECTORY.test(category.name)
    ) {
      continue;
    }
    const categoryPath = path.join(starDirectory, category.name);
    let seriesEntries;
    try {
      seriesEntries = await readdir(categoryPath, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const seriesEntry of seriesEntries) {
      if (
        !seriesEntry.isDirectory() ||
        seriesEntry.name.startsWith('.') ||
        SKIPPED_DIRECTORY.test(seriesEntry.name)
      ) {
        continue;
      }
      directories.push(path.join(categoryPath, seriesEntry.name));
    }
  }
  return directories;
}

export async function listLocalSeriesDirectories(): Promise<string[]> {
  const roots = getMangaLibraryRoots();
  const directories: string[] = [];
  const seen = new Set<string>();
  const push = (directory: string) => {
    const resolved = path.resolve(directory);
    if (seen.has(resolved)) return;
    seen.add(resolved);
    directories.push(resolved);
  };
  for (const root of roots) {
    let entries;
    try {
      entries = await readdir(root, { withFileTypes: true });
    } catch {
      continue;
    }
    const rootLooksLikeSeries = entries.some(
      (entry) =>
        entry.isFile() &&
        (CHAPTER_ARCHIVE.test(entry.name) ||
          SERIES_JSON_FILE.test(entry.name) ||
          COVER_FILE.test(entry.name)),
    );
    let seriesDirectories: string[];
    if (rootLooksLikeSeries) {
      seriesDirectories = [root];
    } else if (path.basename(root).toLowerCase() === 'star') {
      seriesDirectories = await collectStarSeriesDirectories(root);
    } else {
      seriesDirectories = [];
      for (const entry of entries) {
        if (!entry.isDirectory() || SKIPPED_DIRECTORY.test(entry.name)) continue;
        const subdirectory = path.join(root, entry.name);
        if (path.basename(subdirectory).toLowerCase() === 'star') {
          seriesDirectories.push(...(await collectStarSeriesDirectories(subdirectory)));
        } else {
          seriesDirectories.push(subdirectory);
        }
      }
    }
    for (const directory of seriesDirectories) push(directory);
  }
  return directories;
}

export async function findLocalSeriesDirectory(localSeriesId: string): Promise<string | null> {
  const directories = await listLocalSeriesDirectories();
  return directories.find((directory) => stableLocalSeriesId(directory) === localSeriesId) ?? null;
}

async function discoverChaptersWithInfo(seriesDirectory: string): Promise<DiscoveredChapter[]> {
  const candidates = await discoverChapterCandidates(seriesDirectory);
  const chapters: DiscoveredChapter[] = [];
  for (const candidate of candidates) {
    const [{ rawXml, parsed }, info] = await Promise.all([
      readChapterComicInfoRaw(candidate),
      stat(candidate.absolutePath),
    ]);
    const parsedComicInfo = parsed;
    const { comicInfo } = toComicInfo(parsedComicInfo);
    if (rawXml) comicInfo.rawXml = rawXml;
    const names = await listChapterImageNames(candidate.absolutePath);
    chapters.push({
      ...candidate,
      id: stableLocalChapterId(candidate.absolutePath),
      title: parsed?.title || candidate.fallbackTitle,
      index: 0,
      pageCount: names.length,
      ...(candidate.kind === 'file' ? { fileSize: info.size } : {}),
      mtimeMs: info.mtimeMs,
      comicInfo,
      importedComicInfo: parsed,
    });
  }
  const sorted = [...chapters].sort((a, b) => {
    const aNumber = a.importedComicInfo?.number ?? Number.POSITIVE_INFINITY;
    const bNumber = b.importedComicInfo?.number ?? Number.POSITIVE_INFINITY;
    if (aNumber !== bNumber) return aNumber - bNumber;
    const byName = NATURAL_COLLATOR.compare(a.relativePath, b.relativePath);
    if (byName !== 0) return byName;
    return a.id - b.id;
  });
  return sorted.map((chapter, index) => ({
    ...chapter,
    index: index + 1,
    title: chapter.title || `第${index + 1}话`,
  }));
}

function discoveredChapterToApi(
  seriesId: string,
  chapter: DiscoveredChapter,
  coverPath?: string,
): MangaLibraryChapter {
  return {
    id: chapter.id,
    provider: 'local',
    seriesId,
    chapterId: chapter.relativePath,
    title: chapter.title,
    index: chapter.index,
    pageCount: chapter.pageCount,
    quality: 'local',
    localPath: chapter.absolutePath,
    ...(coverPath ? { localCoverPath: coverPath } : {}),
    downloadStatus: 'done',
    downloadError: '',
    origin: 'local',
    ...(chapter.fileSize !== undefined ? { fileSize: chapter.fileSize } : {}),
    downloadedAt: Math.round(chapter.mtimeMs),
    comicInfo: chapter.comicInfo,
  };
}

export async function getLocalSeriesDetail(
  localSeriesId: string,
): Promise<MangaLibrarySeriesDetail | null> {
  const seriesDirectory = await findLocalSeriesDirectory(localSeriesId);
  if (!seriesDirectory) return null;
  const chapters = await discoverChaptersWithInfo(seriesDirectory);
  if (!chapters.length) return null;
  const summary = await buildSeriesSummary(seriesDirectory, chapters.length);
  if (!summary) return null;
  const coverPath = summary.localCoverPath;
  return {
    series: summary,
    chapters: chapters.map((chapter) => discoveredChapterToApi(localSeriesId, chapter, coverPath)),
  };
}

export async function listLocalMangaLibrary(options: {
  keyword?: string;
  filter?: MangaLibraryFilter;
  page: number;
  pageSize: number;
}): Promise<MangaLibraryListResult> {
  const directories = await listLocalSeriesDirectories();
  const summaries: MangaLibrarySeries[] = [];
  for (const directory of directories) {
    try {
      const summary = await buildSeriesSummary(directory);
      if (summary) summaries.push(summary);
    } catch (error) {
      rootLogger.warn({ err: error, directory }, 'read local manga series failed');
    }
  }
  const term = options.keyword?.trim().toLowerCase();
  const filtered = summaries.filter((series) => {
    if (options.filter === 'organized' && !series.organized) return false;
    if (options.filter === 'unorganized' && series.organized) return false;
    if (!term) return true;
    const haystack = [
      series.title,
      series.description,
      series.tags.join(' '),
      series.authors.join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(term);
  });
  filtered.sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title, 'zh-CN'));
  const start = (options.page - 1) * options.pageSize;
  return {
    items: filtered.slice(start, start + options.pageSize),
    total: filtered.length,
    page: options.page,
    pageSize: options.pageSize,
  };
}

export type MangaLibraryScanResult = {
  roots: number;
  seriesCount: number;
  chapterCount: number;
  addedChapters: number;
  updatedChapters: number;
  removedChapters: number;
  errors: Array<{ path: string; message: string }>;
};

export async function scanLocalLibrary(): Promise<MangaLibraryScanResult> {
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
    try {
      await stat(root);
    } catch (error) {
      result.errors.push({
        path: root,
        message: error instanceof Error ? error.message : '无法读取目录',
      });
    }
  }
  const directories = await listLocalSeriesDirectories();
  for (const directory of directories) {
    try {
      const candidates = await discoverChapterCandidates(directory);
      if (!candidates.length) continue;
      const summary = await buildSeriesSummary(directory, candidates.length);
      if (!summary) continue;
      result.seriesCount += 1;
      result.chapterCount += candidates.length;
    } catch (error) {
      result.errors.push({
        path: directory,
        message: error instanceof Error ? error.message : '扫描失败',
      });
    }
  }
  invalidateLocatorCache();
  return result;
}

export async function readLocalCover(
  localSeriesId: string,
): Promise<{ data: Uint8Array; contentType: string } | null> {
  const seriesDirectory = await findLocalSeriesDirectory(localSeriesId);
  if (!seriesDirectory) return null;
  let entries;
  try {
    entries = await readdir(seriesDirectory, { withFileTypes: true });
  } catch {
    return null;
  }
  const cover = findCoverEntry(entries);
  if (!cover) return null;
  const absolute = path.join(seriesDirectory, cover);
  try {
    const data = await readFile(absolute);
    return { data: new Uint8Array(data), contentType: lookup(absolute) || 'image/jpeg' };
  } catch {
    return null;
  }
}

async function buildChapterLocatorMap(): Promise<Map<number, ChapterLocator>> {
  const map = new Map<number, ChapterLocator>();
  const directories = await listLocalSeriesDirectories();
  for (const seriesDirectory of directories) {
    let candidates;
    try {
      candidates = await discoverChapterCandidates(seriesDirectory);
    } catch {
      continue;
    }
    const seriesId = stableLocalSeriesId(seriesDirectory);
    for (const candidate of candidates) {
      const id = stableLocalChapterId(candidate.absolutePath);
      map.set(id, {
        id,
        seriesId,
        seriesDirectory,
        absolutePath: candidate.absolutePath,
        relativePath: candidate.relativePath,
        fallbackTitle: candidate.fallbackTitle,
        kind: candidate.kind,
      });
    }
  }
  return map;
}

export async function findLocalChapterById(chapterId: number): Promise<ChapterLocator | null> {
  if (locatorCache && locatorCache.expiresAt > Date.now()) {
    const cached = locatorCache.map.get(chapterId);
    if (cached) return cached;
  }
  const map = await buildChapterLocatorMap();
  locatorCache = { expiresAt: Date.now() + 30_000, map };
  return map.get(chapterId) ?? null;
}

export type LocalOperationResult<T> =
  | { ok: true; detail: T }
  | { ok: false; status: 400 | 404 | 409; code: ErrorCode; message: MessageKey };

function notFound(message: MessageKey): {
  ok: false;
  status: 404;
  code: ErrorCode;
  message: MessageKey;
} {
  return { ok: false, status: 404, code: ErrorCode.ResourceNotFound, message };
}

async function atomicWrite(absolutePath: string, data: Buffer): Promise<void> {
  const temporary = `${absolutePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  try {
    await writeFile(temporary, data, { mode: 0o600 });
    await rename(temporary, absolutePath);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function writeSeriesMetadataFiles(
  localSeriesId: string,
  metadata: MangaComposedMetadata,
  options: { writeSeriesJson: boolean; writeComicInfo: boolean },
): Promise<{
  detail: MangaLibrarySeriesDetail;
  updatedChapters: number;
  syncedSeriesFiles: number;
}> {
  const detail = await getLocalSeriesDetail(localSeriesId);
  if (!detail) {
    throw new Error('mangaLibrarySeriesNotFound');
  }
  const seriesDirectory = await findLocalSeriesDirectory(localSeriesId);
  if (!seriesDirectory) {
    throw new Error('mangaLibrarySeriesNotFound');
  }
  let syncedSeriesFiles = 0;
  let updatedChapters = 0;
  if (options.writeSeriesJson) {
    await atomicWrite(
      path.join(seriesDirectory, 'series.json'),
      Buffer.from(composeSeriesJson(metadata), 'utf8'),
    );
    syncedSeriesFiles = 1;
  }
  if (options.writeComicInfo) {
    for (const chapter of detail.chapters) {
      if (!chapter.localPath) continue;
      try {
        const chapterInfo = detail.chapters.find((item) => item.id === chapter.id);
        const pageCount = chapterInfo?.pageCount ?? 0;
        if (CHAPTER_ARCHIVE.test(chapter.localPath)) {
          const raw = await readFile(chapter.localPath);
          const updated = updateCbzComicInfo(raw, {
            seriesTitle: metadata.title,
            tags: metadata.tags,
            title: chapter.title,
            number: chapter.index,
            writer: metadata.authors.join(', '),
            summary: metadata.description,
            publisher: metadata.publisher,
          });
          await atomicWrite(chapter.localPath, Buffer.from(updated));
        } else {
          const parsed = chapter.comicInfo;
          const xml = parsed?.hasComicInfo
            ? updateExistingComicInfoXml(
                (await readFile(path.join(chapter.localPath, 'ComicInfo.xml'), 'utf8').catch(
                  () => '',
                )) || composeComicInfo(metadata, chapter, pageCount),
                metadata,
                chapter,
              )
            : composeComicInfo(metadata, chapter, pageCount);
          await atomicWrite(
            path.join(chapter.localPath, 'ComicInfo.xml'),
            Buffer.from(xml, 'utf8'),
          );
        }
        updatedChapters += 1;
      } catch (error) {
        rootLogger.warn(
          { err: error, localSeriesId, chapterId: chapter.id, localPath: chapter.localPath },
          'sync local manga metadata to chapter failed',
        );
      }
    }
  }
  invalidateLocatorCache();
  const nextDetail = await getLocalSeriesDetail(localSeriesId);
  if (!nextDetail) throw new Error('mangaLibrarySeriesNotFound');
  return { detail: nextDetail, updatedChapters, syncedSeriesFiles };
}

function xmlTag(xml: string, tag: string): string | undefined {
  const match = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}>`, 'i').exec(xml);
  return match?.[0];
}

function replaceOrInsertXmlTag(xml: string, tag: string, value: string): string {
  const escaped = value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
  const existing = xmlTag(xml, tag);
  if (existing) {
    const open = existing.match(/^<[^>]+>/)?.[0] ?? `<${tag}>`;
    const close = `</${tag}>`;
    return xml.replace(existing, `${open}${escaped}${close}`);
  }
  return xml.replace(`</ComicInfo>`, `  <${tag}>${escaped}</${tag}>\n</ComicInfo>`);
}

function updateExistingComicInfoXml(
  xml: string,
  metadata: MangaComposedMetadata,
  chapter: { title: string; index: number },
): string {
  let next = replaceOrInsertXmlTag(xml, 'Series', metadata.title);
  next = replaceOrInsertXmlTag(next, 'Title', chapter.title);
  next = replaceOrInsertXmlTag(next, 'Number', String(chapter.index));
  next = replaceOrInsertXmlTag(next, 'Summary', metadata.description);
  next = replaceOrInsertXmlTag(next, 'Writer', metadata.authors.join(', '));
  next = replaceOrInsertXmlTag(next, 'Publisher', metadata.publisher);
  next = replaceOrInsertXmlTag(next, 'Genre', metadata.tags.join(', '));
  next = replaceOrInsertXmlTag(next, 'Tags', metadata.tags.join(', '));
  return next;
}

export async function updateLocalSeriesMetadata(
  localSeriesId: string,
  input: {
    title: string;
    description: string;
    tags: string[];
    authors?: string[];
    status?: string;
    publisher?: string;
  },
): Promise<MangaLibrarySeriesDetail | null> {
  const detail = await getLocalSeriesDetail(localSeriesId);
  if (!detail) return null;
  const metadata: MangaComposedMetadata = {
    title: input.title.trim(),
    description: input.description.trim(),
    tags: normalizeTags(input.tags),
    authors: input.authors !== undefined ? normalizeTags(input.authors) : detail.series.authors,
    status: input.status !== undefined ? input.status.trim() : detail.series.status,
    publisher: input.publisher !== undefined ? input.publisher.trim() : detail.series.publisher,
  };
  const result = await writeSeriesMetadataFiles(localSeriesId, metadata, {
    writeSeriesJson: true,
    writeComicInfo: true,
  });
  return result.detail;
}

export async function updateLocalCover(
  localSeriesId: string,
  data: Uint8Array,
): Promise<MangaLibrarySeriesDetail | null> {
  const seriesDirectory = await findLocalSeriesDirectory(localSeriesId);
  if (!seriesDirectory) return null;
  const jpeg = await sharp(Buffer.from(data)).rotate().jpeg({ quality: 90 }).toBuffer();
  await atomicWrite(path.join(seriesDirectory, 'cover.jpg'), jpeg);
  invalidateLocatorCache();
  return getLocalSeriesDetail(localSeriesId);
}

export async function updateLocalCoverFromChapterPage(
  chapterId: number,
  pageIndex: number,
): Promise<MangaLibrarySeriesDetail | null> {
  const locator = await findLocalChapterById(chapterId);
  if (!locator) return null;
  const image = await readChapterImage(locator.absolutePath, pageIndex - 1);
  if (!image) return null;
  return updateLocalCover(locator.seriesId, image.data);
}

async function ensureCoverFromFirstPage(
  seriesDirectory: string,
  chapters: DiscoveredChapter[],
): Promise<boolean> {
  const entries = await readdir(seriesDirectory, { withFileTypes: true }).catch(() => []);
  if (findCoverEntry(entries)) return true;
  for (const chapter of chapters) {
    const image = await readChapterImage(chapter.absolutePath, 0);
    if (!image) continue;
    try {
      const jpeg = await sharp(Buffer.from(image.data)).rotate().jpeg({ quality: 90 }).toBuffer();
      await atomicWrite(path.join(seriesDirectory, 'cover.jpg'), jpeg);
      return true;
    } catch (error) {
      rootLogger.warn({ err: error, seriesDirectory }, 'generate local manga cover failed');
    }
  }
  return false;
}

export type LocalKomgaResult = {
  syncedSeriesFiles: number;
  updatedChapters: number;
  cover: boolean;
  structure: MangaLibraryStructure;
};

export async function generateLocalKomgaData(
  localSeriesId: string,
): Promise<LocalKomgaResult | null> {
  const detail = await getLocalSeriesDetail(localSeriesId);
  const seriesDirectory = await findLocalSeriesDirectory(localSeriesId);
  if (!detail || !seriesDirectory) return null;
  const metadata: MangaComposedMetadata = {
    title: detail.series.title,
    description: detail.series.description,
    tags: detail.series.tags,
    authors: detail.series.authors,
    status: detail.series.status,
    publisher: detail.series.publisher,
  };
  const written = await writeSeriesMetadataFiles(localSeriesId, metadata, {
    writeSeriesJson: true,
    writeComicInfo: true,
  });
  const discovered = await discoverChaptersWithInfo(seriesDirectory);
  const cover = await ensureCoverFromFirstPage(seriesDirectory, discovered);
  const structure = await getLocalStructure(localSeriesId);
  if (!structure) return null;
  return {
    syncedSeriesFiles: written.syncedSeriesFiles,
    updatedChapters: written.updatedChapters,
    cover,
    structure,
  };
}

export async function generateLocalSeriesJsonFromChapter(
  localSeriesId: string,
  chapterId: number,
): Promise<LocalOperationResult<MangaLibrarySeriesDetail>> {
  const detail = await getLocalSeriesDetail(localSeriesId);
  if (!detail || !detail.chapters.some((chapter) => chapter.id === chapterId)) {
    return notFound('mangaLibraryChapterNotFound');
  }
  const chapter = detail.chapters.find((item) => item.id === chapterId)!;
  if (!chapter.comicInfo?.hasComicInfo) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryComicInfoMissing',
    };
  }
  const parsed = parseComicInfoXml(chapter.comicInfo.rawXml ?? '');
  const metadata: MangaComposedMetadata = {
    title: parsed.series || detail.series.title || pathBasename(detail.series.localSeriesId),
    description: parsed.summary ?? '',
    tags: parsed.tags,
    authors: parsed.authors,
    status: parsed.status ?? '',
    publisher: parsed.publisher ?? '',
  };
  await writeSeriesMetadataFiles(localSeriesId, metadata, {
    writeSeriesJson: true,
    writeComicInfo: false,
  });
  invalidateLocatorCache();
  const next = await getLocalSeriesDetail(localSeriesId);
  if (!next) return notFound('mangaLibrarySeriesNotFound');
  return { ok: true, detail: next };
}

export async function updateLocalChapterComicInfo(
  chapterId: number,
  rawXml: string,
): Promise<LocalOperationResult<MangaLibrarySeriesDetail>> {
  const xml = rawXml.trim();
  if (
    !xml ||
    xml.length > 200_000 ||
    !/<ComicInfo(?:\s|>)/i.test(xml) ||
    !/<\/ComicInfo>/i.test(xml)
  ) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryComicInfoInvalid',
    };
  }
  const locator = await findLocalChapterById(chapterId);
  if (!locator) return notFound('mangaLibraryChapterNotFound');
  try {
    if (CHAPTER_ARCHIVE.test(locator.absolutePath)) {
      const data = await readFile(locator.absolutePath);
      const updated = replaceCbzComicInfo(data, xml);
      await atomicWrite(locator.absolutePath, Buffer.from(updated));
    } else {
      await atomicWrite(path.join(locator.absolutePath, 'ComicInfo.xml'), Buffer.from(xml, 'utf8'));
    }
  } catch (error) {
    rootLogger.warn(
      { err: error, chapterId, localPath: locator.absolutePath },
      'write local ComicInfo failed',
    );
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaMetadataSyncFailed',
    };
  }
  invalidateLocatorCache();
  const moved = await renameArchiveChapters(locator.seriesId, 'index');
  if (!moved) return notFound('mangaLibrarySeriesNotFound');
  return { ok: true, detail: moved };
}

async function moveLocalFile(from: string, to: string): Promise<boolean> {
  if (from === to) return true;
  try {
    await rename(from, to);
    return true;
  } catch {
    return false;
  }
}

async function renameArchiveChapters(
  localSeriesId: string,
  mode: 'index' | 'number',
): Promise<MangaLibrarySeriesDetail | null> {
  const detail = await getLocalSeriesDetail(localSeriesId);
  if (!detail) return null;
  const seriesDirectory = await findLocalSeriesDirectory(localSeriesId);
  if (!seriesDirectory) return null;
  const discovered = await discoverChaptersWithInfo(seriesDirectory);
  const sorted = [...discovered].sort((a, b) => {
    const aNumber = a.importedComicInfo?.number ?? Number.POSITIVE_INFINITY;
    const bNumber = b.importedComicInfo?.number ?? Number.POSITIVE_INFINITY;
    if (aNumber !== bNumber) return aNumber - bNumber;
    const byName = NATURAL_COLLATOR.compare(a.relativePath, b.relativePath);
    if (byName !== 0) return byName;
    return a.id - b.id;
  });
  const used = new Set<string>();
  const moves: Array<{ from: string; to: string }> = [];
  sorted.forEach((chapter, position) => {
    if (chapter.kind !== 'file') return;
    const index = position + 1;
    const number =
      mode === 'number' &&
      chapter.importedComicInfo?.number !== undefined &&
      Number.isFinite(chapter.importedComicInfo.number) &&
      chapter.importedComicInfo.number >= 0
        ? chapter.importedComicInfo.number
        : index;
    let target = buildMangaChapterPath(seriesDirectory, number, chapter.title);
    if (used.has(target.toLowerCase())) {
      target = buildMangaChapterPath(seriesDirectory, number, `${chapter.title} (${chapter.id})`);
    }
    used.add(target.toLowerCase());
    if (target !== chapter.absolutePath) {
      moves.push({ from: chapter.absolutePath, to: target });
    }
  });
  const stamp = Date.now();
  const pending: Array<{ from: string; to: string; temp?: string }> = [];
  for (const move of moves) {
    const temp = path.join(path.dirname(move.from), `.__manga_edit_${stamp}_${pending.length}.cbz`);
    const moved = await moveLocalFile(move.from, temp);
    pending.push({ from: move.from, to: move.to, ...(moved ? { temp } : {}) });
  }
  for (const item of pending) {
    if (!item.temp) continue;
    const moved = await moveLocalFile(item.temp, item.to);
    if (!moved) await moveLocalFile(item.temp, item.from).catch(() => undefined);
  }
  invalidateLocatorCache();
  return getLocalSeriesDetail(localSeriesId);
}

export async function renameLocalChapterFiles(
  localSeriesId: string,
): Promise<LocalOperationResult<MangaLibrarySeriesDetail>> {
  const detail = await renameArchiveChapters(localSeriesId, 'number');
  if (!detail) return notFound('mangaLibrarySeriesNotFound');
  return { ok: true, detail };
}

export async function deleteLocalSeries(
  localSeriesId: string,
): Promise<
  | { ok: true; deletedChapters: number }
  | { ok: false; status: 404; code: ErrorCode; message: MessageKey }
> {
  const seriesDirectory = await findLocalSeriesDirectory(localSeriesId);
  if (!seriesDirectory) return notFound('mangaLibrarySeriesNotFound');
  const candidates = await discoverChapterCandidates(seriesDirectory).catch(() => []);
  await rm(seriesDirectory, { recursive: true, force: true });
  invalidateLocatorCache();
  return { ok: true, deletedChapters: candidates.length };
}

export async function deleteLocalChapter(
  chapterId: number,
): Promise<
  | { ok: true; deletedChapters: number }
  | { ok: false; status: 404; code: ErrorCode; message: MessageKey }
> {
  const locator = await findLocalChapterById(chapterId);
  if (!locator) return notFound('mangaLibraryChapterNotFound');
  await rm(locator.absolutePath, { recursive: true, force: true });
  invalidateLocatorCache();
  return { ok: true, deletedChapters: 1 };
}

export type MangaLibraryOrganizeOptions = {
  categories: string[];
  seriesName: string;
  targetRoot: string;
};

function resolveStarRoot(root: string): string {
  return path.basename(root).toLowerCase() === 'star' ? root : path.join(root, 'star');
}

function resolveTargetRoot(sourceDirectory: string): string | undefined {
  const roots = getMangaLibraryRoots().map((root) => path.resolve(root));
  const containing = roots.find(
    (root) => sourceDirectory === root || sourceDirectory.startsWith(`${root}${path.sep}`),
  );
  return containing ?? roots[0];
}

async function listCategories(starRoot: string): Promise<string[]> {
  try {
    const entries = await readdir(starRoot, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, 'zh-CN'));
  } catch {
    return [];
  }
}

function seriesDirectoryName(seriesTitle: string, localSeriesId: string): string {
  return sanitizeMangaPathSegment(seriesTitle || localSeriesId, '未命名');
}

export async function getLocalOrganizeOptions(
  localSeriesId: string,
): Promise<LocalOperationResult<MangaLibraryOrganizeOptions>> {
  const detail = await getLocalSeriesDetail(localSeriesId);
  const sourceDirectory = await findLocalSeriesDirectory(localSeriesId);
  if (!detail || !sourceDirectory) return notFound('mangaLibrarySeriesNotFound');
  const root = resolveTargetRoot(path.resolve(sourceDirectory));
  if (!root) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryRootRequired',
    };
  }
  const starRoot = resolveStarRoot(root);
  return {
    ok: true,
    detail: {
      categories: await listCategories(starRoot),
      seriesName: seriesDirectoryName(detail.series.title, localSeriesId),
      targetRoot: starRoot,
    },
  };
}

export async function organizeLocalSeries(
  localSeriesId: string,
  rawCategory: string,
): Promise<LocalOperationResult<MangaLibrarySeriesDetail>> {
  const category = sanitizeMangaPathSegment(rawCategory.trim(), '');
  const detail = await getLocalSeriesDetail(localSeriesId);
  const sourceDirectory = await findLocalSeriesDirectory(localSeriesId);
  if (!detail || !sourceDirectory) return notFound('mangaLibrarySeriesNotFound');
  if (!category) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  const source = path.resolve(sourceDirectory);
  const root = resolveTargetRoot(source);
  if (!root || getMangaLibraryRoots().some((item) => path.resolve(item) === source)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryDirectoryNotFound',
    };
  }
  const starRoot = resolveStarRoot(root);
  if (source === starRoot) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryDirectoryNotFound',
    };
  }
  const targetName = seriesDirectoryName(detail.series.title || localSeriesId, localSeriesId);
  const targetDirectory = path.join(starRoot, category, targetName);
  if (targetDirectory === source) {
    return { ok: true, detail };
  }
  if (targetDirectory.startsWith(`${source}${path.sep}`)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryDirectoryNotFound',
    };
  }
  try {
    await stat(targetDirectory);
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'mangaLibraryOrganizeConflict',
    };
  } catch {
    // target does not exist
  }
  try {
    await mkdir(path.dirname(targetDirectory), { recursive: true, mode: 0o700 });
    await rename(source, targetDirectory);
  } catch (error) {
    rootLogger.warn(
      { err: error, localSeriesId, source, targetDirectory },
      'move local manga series failed',
    );
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaMetadataSyncFailed',
    };
  }
  invalidateLocatorCache();
  const nextId = stableLocalSeriesId(targetDirectory);
  const next = await getLocalSeriesDetail(nextId);
  if (!next) return notFound('mangaLibrarySeriesNotFound');
  return { ok: true, detail: next };
}

export async function getLocalStructure(
  localSeriesId: string,
): Promise<MangaLibraryStructure | null> {
  const detail = await getLocalSeriesDetail(localSeriesId);
  const seriesDirectory = await findLocalSeriesDirectory(localSeriesId);
  if (!detail || !seriesDirectory) return null;
  let directoryEntries: Dirent[];
  try {
    directoryEntries = await readdir(seriesDirectory, { withFileTypes: true });
  } catch {
    directoryEntries = [];
  }
  const files = directoryEntries.filter((entry) => entry.isFile() && !entry.name.startsWith('.'));
  const coverEntry = files.find((entry) => COVER_FILE.test(entry.name));
  const seriesJsonEntry = files.find((entry) => SERIES_JSON_FILE.test(entry.name));
  let seriesJsonValid = false;
  if (seriesJsonEntry) {
    try {
      seriesJsonValid =
        parseSeriesJson(
          await readFile(path.join(seriesDirectory, seriesJsonEntry.name), 'utf8'),
        ) !== null;
    } catch {
      seriesJsonValid = false;
    }
  }
  const chapterAbsoluteByPath = new Map<string, number>();
  const chapters: MangaLibraryStructureChapter[] = detail.chapters.map((chapter) => {
    const localPath = chapter.localPath ?? '';
    if (localPath) chapterAbsoluteByPath.set(path.resolve(localPath), chapter.id);
    const isDirectory = Boolean(chapter.localPath && !CHAPTER_ARCHIVE.test(chapter.localPath));
    return {
      id: chapter.id,
      index: chapter.index,
      title: chapter.title,
      localPath,
      kind: isDirectory ? 'folder' : 'cbz',
      exists: Boolean(localPath),
      hasComicInfo: Boolean(chapter.comicInfo?.hasComicInfo),
      pageCount: chapter.pageCount ?? 0,
    };
  });
  const entries: MangaLibraryStructureEntry[] = [];
  for (const entry of directoryEntries) {
    if (entry.name.startsWith('.')) continue;
    const absoluteEntry = path.resolve(path.join(seriesDirectory, entry.name));
    const chapterId = chapterAbsoluteByPath.get(absoluteEntry);
    let role: MangaLibraryStructureEntry['role'] = 'other';
    if (seriesJsonEntry && entry.name === seriesJsonEntry.name) role = 'seriesJson';
    else if (coverEntry && entry.name === coverEntry.name) role = 'cover';
    else if (chapterId !== undefined) role = 'chapter';
    let size: number | undefined;
    if (entry.isFile()) {
      try {
        size = (await stat(path.join(seriesDirectory, entry.name))).size;
      } catch {
        size = undefined;
      }
    }
    entries.push({
      name: entry.name,
      kind: entry.isDirectory() ? 'directory' : 'file',
      ...(size !== undefined ? { size } : {}),
      role,
      ...(chapterId !== undefined ? { chapterId } : {}),
    });
  }
  entries.sort(
    (a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || NATURAL_COLLATOR.compare(a.name, b.name),
  );
  const komgaReady =
    Boolean(seriesJsonEntry) &&
    seriesJsonValid &&
    Boolean(coverEntry) &&
    chapters.length > 0 &&
    chapters.every((chapter) => chapter.exists && chapter.hasComicInfo);
  return {
    localSeriesId,
    directory: seriesDirectory,
    directoryExists: true,
    seriesJson: { exists: Boolean(seriesJsonEntry), valid: seriesJsonValid },
    cover: {
      exists: Boolean(coverEntry),
      ...(coverEntry ? { fileName: coverEntry.name } : {}),
    },
    chapters,
    entries,
    komgaReady,
  };
}

export async function getLocalChapterPages(chapterId: number): Promise<{
  chapterId: number;
  title: string;
  pageCount: number;
  pages: Array<{ index: number; name: string }>;
} | null> {
  const locator = await findLocalChapterById(chapterId);
  if (!locator) return null;
  const images = await listChapterImageNames(locator.absolutePath);
  if (!images.length) return null;
  const detail = await getLocalSeriesDetail(locator.seriesId);
  const chapter = detail?.chapters.find((item) => item.id === chapterId);
  return {
    chapterId,
    title: chapter?.title || locator.fallbackTitle,
    pageCount: images.length,
    pages: images.map((name, index) => ({
      index: index + 1,
      name: path.posix.basename(name.replaceAll('\\', '/')),
    })),
  };
}

export async function readLocalChapterPage(
  chapterId: number,
  pageIndex: number,
): Promise<{ data: Buffer; contentType: string; name: string } | null> {
  const locator = await findLocalChapterById(chapterId);
  if (!locator) return null;
  const entry = await readChapterImage(locator.absolutePath, pageIndex - 1);
  if (!entry) return null;
  return {
    data: entry.data,
    contentType: entry.contentType || lookup(entry.name) || 'image/jpeg',
    name: entry.name,
  };
}

export async function resolveLocalChapterPath(
  localSeriesId: string,
  chapterId: number,
): Promise<{
  localPath: string;
  chapter: MangaLibraryChapter;
  detail: MangaLibrarySeriesDetail;
} | null> {
  const detail = await getLocalSeriesDetail(localSeriesId);
  if (!detail) return null;
  const chapter = detail.chapters.find((item) => item.id === chapterId);
  if (!chapter?.localPath) return null;
  return { localPath: chapter.localPath, chapter, detail };
}
