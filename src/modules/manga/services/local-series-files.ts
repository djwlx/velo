import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import type { MangaLibrarySeriesDetail, MangaLibraryStructure } from '../types.js';
import {
  findLocalSeriesDirectory,
  generateLocalKomgaData,
  generateLocalSeriesJsonFromChapter,
  getLocalSeriesDetail,
  updateLocalCover,
  updateLocalCoverFromChapterPage,
} from './local-library.js';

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

export async function updateMangaLibraryCover(
  localSeriesId: string,
  data: Uint8Array,
): Promise<UpdateMangaLibraryCoverResult> {
  const directory = await findLocalSeriesDirectory(localSeriesId);
  if (!directory) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  try {
    const detail = await updateLocalCover(localSeriesId, data);
    if (!detail) {
      return {
        ok: false,
        status: 404,
        code: ErrorCode.ResourceNotFound,
        message: 'mangaLibrarySeriesNotFound',
      };
    }
    return { ok: true, detail };
  } catch {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryCoverInvalid',
    };
  }
}

export async function generateMangaLibraryKomgaData(
  localSeriesId: string,
): Promise<GenerateMangaLibraryKomgaResult> {
  const detail = await getLocalSeriesDetail(localSeriesId);
  if (!detail) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'mangaLibrarySeriesNotFound',
    };
  }
  try {
    const result = await generateLocalKomgaData(localSeriesId);
    if (!result) {
      return {
        ok: false,
        status: 404,
        code: ErrorCode.ResourceNotFound,
        message: 'mangaLibrarySeriesNotFound',
      };
    }
    return { ok: true, ...result };
  } catch {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaMetadataSyncFailed',
    };
  }
}

export async function generateMangaLibrarySeriesJsonFromChapter(
  localSeriesId: string,
  chapterId: number,
) {
  return generateLocalSeriesJsonFromChapter(localSeriesId, chapterId);
}

export async function updateMangaLibraryCoverFromChapterPage(
  chapterId: number,
  pageIndex: number,
): Promise<UpdateMangaLibraryCoverResult> {
  try {
    const detail = await updateLocalCoverFromChapterPage(chapterId, pageIndex);
    if (!detail) {
      return {
        ok: false,
        status: 404,
        code: ErrorCode.ResourceNotFound,
        message: 'mangaLibraryPageNotFound',
      };
    }
    return { ok: true, detail };
  } catch {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'mangaLibraryCoverInvalid',
    };
  }
}
