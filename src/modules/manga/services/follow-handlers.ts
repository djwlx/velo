import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { rootLogger } from '../../../libs/logger.js';
import { readJsonRecord } from '../../../utils/request.js';
import { fail, success } from '../../../utils/response.js';
import {
  addMangaFollow,
  downloadMangaFollow,
  listMangaFollows,
  setMangaFollowIncludedChapters,
} from './follow.js';
import { checkMangaFollowUpdates, startMangaFollowUpdates } from './library-updates.js';
import { deleteMangaFollowSeries } from './library.js';

function parsePage(value: string | undefined): number | undefined {
  if (value === undefined || value === '') return 1;
  if (!/^\d+$/.test(value)) return undefined;
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 && page <= 1000 ? page : undefined;
}

function parsePageSize(value: string | undefined): number | undefined {
  if (value === undefined || value === '') return 24;
  if (!/^\d+$/.test(value)) return undefined;
  const pageSize = Number(value);
  return Number.isSafeInteger(pageSize) && pageSize >= 1 && pageSize <= 100 ? pageSize : undefined;
}

export const listMangaFollowHandler: Handler = (c) => {
  c.header('Cache-Control', 'no-store');
  const page = parsePage(c.req.query('page'));
  const pageSize = parsePageSize(c.req.query('pageSize'));
  if (page === undefined || pageSize === undefined) {
    return c.json(fail('invalidPagination', ErrorCode.ValidationFailed), 400);
  }
  const keyword = c.req.query('keyword')?.trim() ?? '';
  const filter = c.req.query('filter')?.trim() ?? '';
  if (filter && filter !== 'pendingUpdate') {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  return c.json(
    success(
      listMangaFollows({
        ...(keyword ? { keyword } : {}),
        ...(filter === 'pendingUpdate' ? { filter: 'pendingUpdate' as const } : {}),
        page,
        pageSize,
      }),
    ),
  );
};

export const addMangaFollowHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const provider = typeof record.provider === 'string' ? record.provider : '';
  const seriesId = typeof record.seriesId === 'string' ? record.seriesId : '';
  const quality = typeof record.quality === 'string' ? record.quality : undefined;
  if (record.quality !== undefined && typeof record.quality !== 'string') {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await addMangaFollow({
      provider,
      seriesId,
      ...(quality ? { quality } : {}),
    });
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success(result.follow));
  } catch (error) {
    rootLogger.error({ err: error, provider, seriesId }, 'add manga follow failed');
    return c.json(fail('mangaProviderDetailFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const setMangaFollowChaptersHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const followId = typeof record.followId === 'string' ? record.followId.trim() : '';
  if (
    !followId ||
    followId.length > 500 ||
    !Array.isArray(record.chapterIds) ||
    record.chapterIds.length > 10000 ||
    record.chapterIds.some((id) => typeof id !== 'string')
  ) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await setMangaFollowIncludedChapters({
      followId,
      chapterIds: record.chapterIds as string[],
    });
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success(result.follow));
  } catch (error) {
    rootLogger.error({ err: error, followId }, 'set manga follow chapters failed');
    return c.json(fail('mangaProviderChaptersFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const deleteMangaFollowHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const followId = typeof record.followId === 'string' ? record.followId.trim() : '';
  if (!followId || followId.length > 500) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  try {
    const result = await deleteMangaFollowSeries(followId);
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success({ deletedChapters: result.deletedChapters }));
  } catch (error) {
    rootLogger.error({ err: error, followId }, 'delete manga follow failed');
    return c.json(fail('internalError', ErrorCode.InternalError), 500);
  }
};

export const checkMangaFollowUpdatesHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const result = await checkMangaFollowUpdates({ signal: c.req.raw.signal });
  return c.json(success(result));
};

export const updateMangaFollowHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record || !Array.isArray(record.items) || record.items.length === 0) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  if (record.items.length > 200) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const targets: Array<{ followId: string; chapterIds?: string[] }> = [];
  for (const rawItem of record.items) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    const item = rawItem as Record<string, unknown>;
    const followId = typeof item.followId === 'string' ? item.followId.trim() : '';
    if (!followId || followId.length > 500) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    let chapterIds: string[] | undefined;
    if (item.chapterIds !== undefined) {
      if (
        !Array.isArray(item.chapterIds) ||
        item.chapterIds.length > 10000 ||
        item.chapterIds.some((id) => typeof id !== 'string')
      ) {
        return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
      }
      chapterIds = item.chapterIds as string[];
    }
    targets.push({ followId, ...(chapterIds ? { chapterIds } : {}) });
  }
  try {
    const result = await startMangaFollowUpdates(targets);
    return c.json(success(result));
  } catch (error) {
    rootLogger.error({ err: error }, 'update manga follow failed');
    return c.json(fail('mangaProviderRequestFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};

export const downloadMangaFollowHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = await readJsonRecord(c.req);
  if (!record) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  let followId = typeof record.followId === 'string' ? record.followId.trim() : '';
  const quality = typeof record.quality === 'string' ? record.quality : undefined;
  if (record.quality !== undefined && typeof record.quality !== 'string') {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  let chapterIds: string[] | undefined;
  if (record.chapterIds !== undefined) {
    if (
      !Array.isArray(record.chapterIds) ||
      record.chapterIds.length > 10000 ||
      record.chapterIds.some((id) => typeof id !== 'string')
    ) {
      return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
    }
    chapterIds = record.chapterIds as string[];
  }
  if (!followId) {
    const provider = typeof record.provider === 'string' ? record.provider : '';
    const seriesId = typeof record.seriesId === 'string' ? record.seriesId : '';
    const added = await addMangaFollow({
      provider,
      seriesId,
      ...(quality ? { quality } : {}),
    });
    if (!added.ok) {
      return c.json(fail(added.message, added.code), added.status);
    }
    followId = added.follow.followId;
  }
  try {
    const result = await downloadMangaFollow({
      followId,
      ...(quality ? { quality } : {}),
      ...(chapterIds?.length ? { chapterIds } : {}),
    });
    if (!result.ok) {
      return c.json(fail(result.message, result.code), result.status);
    }
    return c.json(success(result));
  } catch (error) {
    rootLogger.error({ err: error, followId }, 'download manga follow failed');
    return c.json(fail('mangaProviderRequestFailed', ErrorCode.ExternalServiceFailed), 502);
  }
};
