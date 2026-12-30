import { readdir, stat } from 'node:fs/promises';

import { ErrorCode } from '@velo/shared';
import sharp from 'sharp';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import {
  listMangaRowsByLocalSeries,
  updateMangaSeriesLocalCoverPath,
} from '../repositories/library.js';
import type { MangaRow } from '../schema.js';
import { readChapterImage } from '../utils/chapter-content.js';
import { resolveLocalSeriesDirectory, selectCanonicalMangaRow } from '../utils/series.js';
import {
  buildMangaCoverPath,
  readMangaLocalImage,
  resolveMangaStoredPath,
  writeMangaLocalFile,
} from '../utils/storage.js';
import { getMangaLibrarySeries } from './library.js';
import type { MangaLibrarySeriesDetail } from './library.js';
import { syncMangaLibraryFiles } from './metadata.js';
import { getMangaLibraryStructure } from './structure.js';
import type { MangaLibraryStructure } from './structure.js';

const COVER_FILE = /^(?:cover|folder|series|poster)\.(?:jpe?g|png|webp|tbn)$/i;

export type UpdateMangaLibraryCoverResult =
  | { ok: true; detail: MangaLibrarySeriesDetail }
  | { ok: false; status: 400 | 404; code: ErrorCode; message: MessageKey };

export type GenerateMangaLibraryKomgaResult =
  | {
      ok: true;
      syncedSeriesFiles: number;
      updatedChapters: number;
      cover: boolean;
      structure: MangaLibraryStructure;
    }
  | { ok: false; status: 400 | 404; code: ErrorCode; message: MessageKey };

async function normalizeCoverJpeg(data: Uint8Array): Promise<Buffer> {
  return sharp(Buffer.from(data))
    .rotate()
    .resize({ width: 1200, height: 1800, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 90 })
    .toBuffer();
}

async function findExistingCoverFile(absoluteDirectory: string): Promise<string | undefined> {
  try {
    const entries = await readdir(absoluteDirectory, { withFileTypes: true });
    const covers = entries
      .filter((entry) => entry.isFile() && COVER_FILE.test(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => Number(!/^cover\./i.test(a)) - Number(!/^cover\./i.test(b)));
    return covers[0];
  } catch {
    return undefined;
  }
}

export async function updateMangaLibraryCover(
  localSeriesId: string,
  data: Uint8Array,
): Promise<UpdateMangaLibraryCoverResult> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  if (!rows.length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  const directory = resolveLocalSeriesDirectory(rows);
  const absoluteDirectory = directory ? resolveMangaStoredPath(directory) : null;
  if (!directory || !absoluteDirectory) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryDirectoryNotFound',
    };
  }
  try {
    const info = await stat(absoluteDirectory);
    if (!info.isDirectory()) throw new Error('series directory missing');
  } catch {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryDirectoryNotFound',
    };
  }

  let jpeg: Buffer;
  try {
    jpeg = await normalizeCoverJpeg(data);
  } catch {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryCoverInvalid',
    };
  }

  const coverPath = buildMangaCoverPath(directory);
  await writeMangaLocalFile(coverPath, jpeg);
  updateMangaSeriesLocalCoverPath(localSeriesId, coverPath);
  const detail = getMangaLibrarySeries(localSeriesId);
  if (!detail) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  return { ok: true, detail };
}

async function ensureKomgaCover(rows: MangaRow[], directory: string): Promise<boolean> {
  const absoluteDirectory = resolveMangaStoredPath(directory);
  if (!absoluteDirectory) return false;
  const existing = await findExistingCoverFile(absoluteDirectory);
  if (existing) {
    const coverPath = `${directory}/${existing}`;
    if (rows.some((row) => row.localCoverPath !== coverPath)) {
      updateMangaSeriesLocalCoverPath(rows[0]!.localSeriesId, coverPath);
    }
    return true;
  }

  const canonical = selectCanonicalMangaRow(rows) ?? rows[0]!;
  let imageData: Uint8Array | undefined;
  const coverSource =
    canonical.localCoverPath ?? rows.find((row) => row.localCoverPath)?.localCoverPath;
  if (coverSource) {
    const image = await readMangaLocalImage(coverSource);
    if (image) imageData = image.data;
  }
  if (!imageData) {
    for (const row of rows) {
      if (!row.localPath) continue;
      const image = await readChapterImage(row.localPath, 0);
      if (image) {
        imageData = image.data;
        break;
      }
    }
  }
  if (!imageData) return false;
  try {
    const jpeg = await normalizeCoverJpeg(imageData);
    const coverPath = buildMangaCoverPath(directory);
    await writeMangaLocalFile(coverPath, jpeg);
    updateMangaSeriesLocalCoverPath(rows[0]!.localSeriesId, coverPath);
    return true;
  } catch (error) {
    rootLogger.warn(
      { err: error, localSeriesId: rows[0]!.localSeriesId },
      'generate komga cover failed',
    );
    return false;
  }
}

export async function generateMangaLibraryKomgaData(
  localSeriesId: string,
): Promise<GenerateMangaLibraryKomgaResult> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  if (!rows.length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  const directory = resolveLocalSeriesDirectory(rows);
  const absoluteDirectory = directory ? resolveMangaStoredPath(directory) : null;
  let directoryExists = false;
  if (absoluteDirectory) {
    try {
      directoryExists = (await stat(absoluteDirectory)).isDirectory();
    } catch {
      directoryExists = false;
    }
  }
  if (!directory || !directoryExists) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryDirectoryNotFound',
    };
  }

  const synced = await syncMangaLibraryFiles(localSeriesId);
  const cover = await ensureKomgaCover(rows, directory);
  const structure = await getMangaLibraryStructure(localSeriesId);
  if (!structure) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  return {
    ok: true,
    syncedSeriesFiles: synced?.syncedSeriesFiles ?? 0,
    updatedChapters: synced?.updatedChapters ?? 0,
    cover,
    structure,
  };
}
