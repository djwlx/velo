import type { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import type { MangaLibrarySeriesDetail } from '../types.js';
import {
  findLocalSeriesDirectory,
  getLocalOrganizeOptions,
  organizeLocalSeries,
} from './local-library.js';

export type MangaLibraryOrganizeOptions = {
  categories: string[];
  seriesName: string;
  targetRoot: string;
};

export type MangaLibraryOrganizeOptionsResult =
  | { ok: true; options: MangaLibraryOrganizeOptions }
  | {
      ok: false;
      status: 400 | 404;
      code: ErrorCode;
      message: MessageKey;
    };

export type MangaLibraryOrganizeResult =
  | { ok: true; detail: MangaLibrarySeriesDetail; targetPath: string }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

export async function getMangaLibraryOrganizeOptions(
  localSeriesId: string,
): Promise<MangaLibraryOrganizeOptionsResult> {
  const result = await getLocalOrganizeOptions(localSeriesId);
  if (!result.ok) {
    return {
      ok: false,
      status: result.status === 404 ? 404 : 400,
      code: result.code,
      message: result.message,
    };
  }
  return { ok: true, options: result.detail };
}

export async function organizeMangaLibrarySeries(input: {
  localSeriesId: string;
  category: string;
}): Promise<MangaLibraryOrganizeResult> {
  const result = await organizeLocalSeries(input.localSeriesId, input.category);
  if (!result.ok) return result;
  const targetPath = (await findLocalSeriesDirectory(result.detail.series.localSeriesId)) ?? '';
  return {
    ok: true,
    detail: result.detail,
    targetPath,
  };
}
