import { createHash } from 'node:crypto';

import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import { hasActiveTask } from '../../task/service.js';
import { TASK_TYPE } from '../../task/types.js';
import {
  getMangaRowById,
  listMangaRowsByLocalSeries,
  updateMangaChapterOrder,
  updateMangaChapterState,
} from '../repositories/library.js';
import type { MangaRow } from '../schema.js';
import { updateCbzComicInfo } from '../utils/cbz.js';
import {
  mangaLocalFileExists,
  readMangaLocalFile,
  statMangaLocalEntry,
  writeMangaLocalFile,
} from '../utils/storage.js';
import { normalizeMangaLibraryChapterOrder } from './chapter-files.js';
import { composeComicInfo, mangaSeriesTaskScope } from './library.js';

export type UpdateMangaLibraryChapterResult =
  | { ok: true; id: number; title: string; index: number }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

export type ReorderMangaLibraryChaptersResult =
  | { ok: true; chapterIds: number[] }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code: ErrorCode;
      message: MessageKey;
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

function comicInfoExtras(row: MangaRow): { writer: string; summary: string; publisher: string } {
  let metadata: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(row.metadata);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      metadata = parsed as Record<string, unknown>;
    }
  } catch {
    metadata = {};
  }
  const authors = Array.isArray(metadata.authors)
    ? metadata.authors.filter((value): value is string => typeof value === 'string')
    : [];
  const writer = authors.length
    ? authors.join(', ')
    : typeof metadata.author === 'string'
      ? metadata.author
      : '';
  return {
    writer,
    summary: row.description,
    publisher: typeof metadata.publisher === 'string' ? metadata.publisher : '',
  };
}

export async function updateMangaLibraryChapter(
  chapterId: number,
  input: { title?: string; index?: number },
): Promise<UpdateMangaLibraryChapterResult> {
  const row = getMangaRowById(chapterId);
  if (!row) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibraryChapterNotFound',
    };
  }
  if (hasActiveTask(TASK_TYPE.mangaDownloadSeries, mangaSeriesTaskScope(row.localSeriesId))) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'mangaDownloadRunning',
    };
  }
  const rows = listMangaRowsByLocalSeries(row.localSeriesId);
  const nextTitle = input.title ?? (row.chapterTitle || `第${row.chapterIndex}话`);
  if (input.index !== undefined && (input.index < 1 || input.index > rows.length)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  if (input.index !== undefined && input.index !== row.chapterIndex) {
    const orderedIds = rows.map((item) => item.id).filter((id) => id !== chapterId);
    orderedIds.splice(input.index - 1, 0, chapterId);
    updateMangaChapterOrder(row.localSeriesId, orderedIds);
  }
  if (nextTitle !== row.chapterTitle) {
    updateMangaChapterState(chapterId, { chapterTitle: nextTitle });
  }
  await normalizeMangaLibraryChapterOrder(row.localSeriesId);
  const updatedRow = getMangaRowById(chapterId) ?? row;
  const entry = updatedRow.localPath ? statMangaLocalEntry(updatedRow.localPath) : null;
  if (updatedRow.localPath && entry?.isDirectory) {
    try {
      await writeMangaLocalFile(
        `${updatedRow.localPath}/ComicInfo.xml`,
        Buffer.from(composeComicInfo(updatedRow, updatedRow.pageCount ?? 0), 'utf8'),
      );
    } catch (error) {
      rootLogger.warn(
        { err: error, chapterId, localPath: updatedRow.localPath },
        'sync updated manga chapter metadata to folder failed',
      );
    }
  } else if (updatedRow.localPath && mangaLocalFileExists(updatedRow.localPath)) {
    try {
      const data = await readMangaLocalFile(updatedRow.localPath);
      if (data) {
        const updated = updateCbzComicInfo(data, {
          seriesTitle: updatedRow.seriesTitle || updatedRow.seriesId,
          tags: parseStringArray(updatedRow.tags),
          title: nextTitle,
          number: updatedRow.chapterIndex,
          ...comicInfoExtras(updatedRow),
        });
        const updatedBuffer = Buffer.from(updated);
        await writeMangaLocalFile(updatedRow.localPath, updatedBuffer);
        updateMangaChapterState(chapterId, {
          fileSize: updatedBuffer.length,
          fileMtime: Date.now(),
          sha256: createHash('sha256').update(updatedBuffer).digest('hex'),
        });
      }
    } catch (error) {
      rootLogger.warn(
        { err: error, chapterId, localPath: updatedRow.localPath },
        'sync updated manga chapter metadata to cbz failed',
      );
    }
  }
  return {
    ok: true,
    id: chapterId,
    title: nextTitle,
    index: updatedRow.chapterIndex,
  };
}

export async function reorderMangaLibraryChapters(
  localSeriesId: string,
  chapterIds: readonly number[],
): Promise<ReorderMangaLibraryChaptersResult> {
  const rows = listMangaRowsByLocalSeries(localSeriesId);
  if (!rows.length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  if (hasActiveTask(TASK_TYPE.mangaDownloadSeries, mangaSeriesTaskScope(localSeriesId))) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'mangaDownloadRunning',
    };
  }
  const existingIds = new Set(rows.map((row) => row.id));
  const nextIds = new Set(chapterIds);
  if (
    chapterIds.length !== rows.length ||
    nextIds.size !== chapterIds.length ||
    chapterIds.some((id) => !existingIds.has(id))
  ) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  updateMangaChapterOrder(localSeriesId, chapterIds);
  await normalizeMangaLibraryChapterOrder(localSeriesId);
  return { ok: true, chapterIds: [...chapterIds] };
}
