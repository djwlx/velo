import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { rootLogger } from '../../../libs/logger.js';
import { readJsonRecord } from '../../../utils/request.js';
import { fail, success } from '../../../utils/response.js';
import {
  getLocalStructure,
  renameLocalChapterFiles,
  scanLocalLibrary,
  updateLocalChapterComicInfo,
} from './local-library.js';
import {
  generateMangaLibraryKomgaData,
  generateMangaLibrarySeriesJsonFromChapter,
  updateMangaLibraryCover,
} from './local-series-files.js';
import { getMangaLibraryOrganizeOptions, organizeMangaLibrarySeries } from './organize.js';
import { compareMangaLibraryQuality } from './quality-compare.js';
import { listMangaLibraryRoots, saveMangaLibraryRoots } from './roots.js';

function readRequiredString(
  record: Record<string, unknown>,
  key: string,
  maxLength = 500,
): string | undefined {
  const value = record[key];
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) return undefined;
  return trimmed;
}

export const getMangaLibraryRootsHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success({ roots: listMangaLibraryRoots() }));
};

export const putMangaLibraryRootsHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record || !Array.isArray(record.roots)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const roots: string[] = [];
  for (const value of record.roots) {
    if (typeof value !== 'string') {
      return c.json(fail('invalidMangaLibraryRoots', ErrorCode.ValidationFailed), 400);
    }
    roots.push(value);
  }
  const result = saveMangaLibraryRoots(roots);
  if (!result.ok) {
    return c.json(fail(result.message, ErrorCode.ValidationFailed), 400);
  }
  return c.json(success({ roots: result.roots }));
};

let scanning = false;

export const scanMangaLibraryHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  if (scanning) {
    return c.json(fail('mangaScanRunning', ErrorCode.ResourceConflict), 409);
  }
  if (!listMangaLibraryRoots().length) {
    return c.json(fail('mangaLibraryRootRequired', ErrorCode.ValidationFailed), 400);
  }
  scanning = true;
  try {
    const result = await scanLocalLibrary();
    return c.json(success(result));
  } catch (error) {
    rootLogger.error({ err: error }, 'scan manga library failed');
    return c.json(fail('mangaLibraryScanFailed', ErrorCode.InternalError), 500);
  } finally {
    scanning = false;
  }
};

export const getMangaLibraryOrganizeOptionsHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const localSeriesId = c.req.query('localSeriesId')?.trim() ?? '';
  if (!localSeriesId || localSeriesId.length > 500) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await getMangaLibraryOrganizeOptions(localSeriesId);
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success(result.options));
  } catch (error) {
    rootLogger.error({ err: error, localSeriesId }, 'read manga organize options failed');
    return c.json(fail('internalError', ErrorCode.InternalError), 500);
  }
};

export const organizeMangaLibrarySeriesHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const localSeriesId = readRequiredString(record, 'localSeriesId');
  const category = readRequiredString(record, 'category', 120);
  if (!localSeriesId || !category) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await organizeMangaLibrarySeries({ localSeriesId, category });
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success(result.detail));
  } catch (error) {
    rootLogger.error({ err: error, localSeriesId }, 'organize manga series failed');
    return c.json(fail('internalError', ErrorCode.InternalError), 500);
  }
};

export const compareMangaLibraryQualityHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const localSeriesId = readRequiredString(record, 'localSeriesId');
  const localChapterId =
    typeof record.localChapterId === 'number' &&
    Number.isSafeInteger(record.localChapterId) &&
    record.localChapterId > 0
      ? record.localChapterId
      : undefined;
  const provider = readRequiredString(record, 'provider', 32)?.toLowerCase();
  const remoteChapterId = readRequiredString(record, 'remoteChapterId');
  const quality =
    typeof record.quality === 'string' && record.quality.trim() ? record.quality.trim() : undefined;
  if (
    !localSeriesId ||
    !localChapterId ||
    !provider ||
    !remoteChapterId ||
    (record.quality !== undefined && typeof record.quality !== 'string')
  ) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await compareMangaLibraryQuality({
      localSeriesId,
      localChapterId,
      provider,
      remoteChapterId,
      ...(quality ? { quality } : {}),
    });
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success(result.compare));
  } catch (error) {
    rootLogger.error(
      { err: error, localSeriesId, localChapterId, remoteChapterId },
      'compare manga quality failed',
    );
    return c.json(fail('mangaProviderRequestFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const getMangaLibraryStructureHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const localSeriesId = c.req.query('localSeriesId')?.trim() ?? '';
  if (!localSeriesId || localSeriesId.length > 500) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const structure = await getLocalStructure(localSeriesId);
    if (!structure) {
      return c.json(fail('mangaLibrarySeriesNotFound', ErrorCode.ResourceNotFound), 404);
    }
    return c.json(success(structure));
  } catch (error) {
    rootLogger.error({ err: error, localSeriesId }, 'read manga library structure failed');
    return c.json(fail('internalError', ErrorCode.InternalError), 500);
  }
};

export const updateMangaLibraryCoverHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  let body: Record<string, unknown>;
  try {
    body = await c.req.parseBody();
  } catch {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const localSeriesId = typeof body.localSeriesId === 'string' ? body.localSeriesId.trim() : '';
  const file = body.file;
  if (!localSeriesId || localSeriesId.length > 500 || !(file instanceof File) || file.size <= 0) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const result = await updateMangaLibraryCover(localSeriesId, data);
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success(result.detail));
  } catch (error) {
    rootLogger.error({ err: error, localSeriesId }, 'update manga library cover failed');
    return c.json(fail('mangaMetadataSyncFailed', ErrorCode.InternalError), 500);
  }
};

export const generateMangaLibraryKomgaHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const localSeriesId = readRequiredString(record, 'localSeriesId');
  if (!localSeriesId) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await generateMangaLibraryKomgaData(localSeriesId);
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(
      success({
        syncedSeriesFiles: result.syncedSeriesFiles,
        updatedChapters: result.updatedChapters,
        cover: result.cover,
        structure: result.structure,
      }),
    );
  } catch (error) {
    rootLogger.error({ err: error, localSeriesId }, 'generate manga komga data failed');
    return c.json(fail('mangaMetadataSyncFailed', ErrorCode.InternalError), 500);
  }
};

export const generateMangaLibrarySeriesJsonHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const localSeriesId = readRequiredString(record, 'localSeriesId');
  const chapterId =
    typeof record.chapterId === 'number' &&
    Number.isSafeInteger(record.chapterId) &&
    record.chapterId > 0
      ? record.chapterId
      : undefined;
  if (!localSeriesId || !chapterId) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await generateMangaLibrarySeriesJsonFromChapter(localSeriesId, chapterId);
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success(result.detail));
  } catch (error) {
    rootLogger.error({ err: error, localSeriesId, chapterId }, 'generate manga series.json failed');
    return c.json(fail('mangaMetadataSyncFailed', ErrorCode.InternalError), 500);
  }
};

export const updateMangaLibraryChapterComicInfoHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const rawId = c.req.param('id');
  const chapterId = rawId && /^\d+$/.test(rawId) ? Number(rawId) : NaN;
  if (!Number.isSafeInteger(chapterId) || chapterId <= 0) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = await readJsonRecord(c.req);
  if (!record || typeof record.xml !== 'string') {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await updateLocalChapterComicInfo(chapterId, record.xml);
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success(result.detail));
  } catch (error) {
    rootLogger.error({ err: error, chapterId }, 'update manga chapter ComicInfo failed');
    return c.json(fail('mangaMetadataSyncFailed', ErrorCode.InternalError), 500);
  }
};

export const renameMangaLibraryChapterFilesHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const localSeriesId = readRequiredString(record, 'localSeriesId');
  if (!localSeriesId) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await renameLocalChapterFiles(localSeriesId);
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success(result.detail));
  } catch (error) {
    rootLogger.error({ err: error, localSeriesId }, 'rename manga chapter files failed');
    return c.json(fail('mangaMetadataSyncFailed', ErrorCode.InternalError), 500);
  }
};
