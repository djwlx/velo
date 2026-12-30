import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import { createTaskBatch, hasActiveTask, waitForTask } from '../../task/service.js';
import { TASK_TYPE } from '../../task/types.js';
import { findPicProvider, picProviders } from '../providers/index.js';
import {
  getExternalFileCounts,
  listExistingSeriesIds,
  savePicSeries,
} from '../repositories/external-files.js';
import type { PicItem, PicProvider, ProviderPic } from '../types.js';
import { dateStringToDate, todayDateString } from '../utils/cache-dates.js';

export type ProviderCacheStats = {
  provider: string;
  seriesCount: number;
  itemCount: number;
  localCount: number;
  taggedCount: number;
};

export type StartProviderCacheResult =
  | { ok: true; taskId: string }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

export type ProviderCacheTaskProgress = {
  state: 'running' | 'done' | 'failed';
  cachedItems: number;
  error?: string;
};

const PROVIDER_CACHE_TASK_TYPES = [TASK_TYPE.picProviderCache] as const;
const DEFAULT_CACHE_LIMIT = 100;
const MAX_CACHE_LIMIT = 1000;

export function listProviderCacheStats(): ProviderCacheStats[] {
  const counts = new Map(
    getExternalFileCounts().map((row) => [
      row.source,
      {
        seriesCount: row.seriesCount,
        itemCount: row.itemCount,
        localCount: row.localCount,
        taggedCount: row.taggedCount,
      },
    ]),
  );

  return picProviders.map((provider) => {
    const count = counts.get(provider.key);
    return {
      provider: provider.key,
      seriesCount: count?.seriesCount ?? 0,
      itemCount: count?.itemCount ?? 0,
      localCount: count?.localCount ?? 0,
      taggedCount: count?.taggedCount ?? 0,
    };
  });
}

export function cacheProviderPicsForDate(
  provider: PicProvider,
  date: string,
  pics: ProviderPic[],
): number {
  let saved = 0;
  for (const pic of pics) {
    const item: PicItem = {
      provider: provider.key,
      providerName: provider.name,
      category: provider.category,
      ...pic,
      publishedAt: dateStringToDate(date),
    };
    savePicSeries(item);
    saved += 1;
  }
  return saved;
}

export async function cacheProviderLatest(input: {
  provider: string;
  limit: number;
}): Promise<{ fetched: number; saved: number; skipped: number }> {
  const provider = findPicProvider(input.provider);
  if (!provider) throw new Error(`未知图源：${input.provider}`);
  const pics = await provider.listLatest(input.limit);
  const uniquePics = new Map<string, ProviderPic>();
  for (const pic of pics) {
    if (!uniquePics.has(pic.id)) uniquePics.set(pic.id, pic);
  }
  const candidates = [...uniquePics.values()];
  const existing = new Set(
    listExistingSeriesIds(
      provider.key,
      candidates.map((pic) => pic.id),
    ),
  );
  let saved = 0;
  for (const pic of candidates) {
    if (existing.has(pic.id)) continue;
    const item: PicItem = {
      provider: provider.key,
      providerName: provider.name,
      category: provider.category,
      ...pic,
      publishedAt: pic.publishedAt ?? dateStringToDate(todayDateString()),
    };
    savePicSeries(item);
    saved += 1;
  }
  return {
    fetched: candidates.length,
    saved,
    skipped: candidates.length - saved,
  };
}

export function startProviderCache(input: {
  provider?: string;
  limit?: number;
}): StartProviderCacheResult {
  const rawProvider = input.provider?.trim();
  if (!rawProvider) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidProvider',
    };
  }
  const provider = findPicProvider(rawProvider);
  if (!provider) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'invalidProvider',
    };
  }

  const limit = input.limit ?? DEFAULT_CACHE_LIMIT;
  if (
    typeof limit !== 'number' ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > MAX_CACHE_LIMIT
  ) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  if (hasActiveTask(PROVIDER_CACHE_TASK_TYPES, provider.key)) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'providerCacheRunning',
    };
  }

  const batch = createTaskBatch({
    scope: provider.key,
    tasks: [
      {
        type: TASK_TYPE.picProviderCache,
        title: `缓存图源 ${provider.name} 最新 ${limit} 个系列`,
        extra: { provider: provider.key, limit },
      },
    ],
  });

  rootLogger.info(
    { batchId: batch.batchId, provider: provider.key, limit },
    'provider cache task created',
  );
  return { ok: true, taskId: batch.tasks[0]?.id ?? '' };
}

export async function waitForProviderCacheTask(
  taskId: string,
): Promise<ProviderCacheTaskProgress | null> {
  const task = await waitForTask(taskId);
  if (!task) return null;
  const saved = task.result?.saved;
  return {
    state: task.status === 'done' ? 'done' : 'failed',
    cachedItems: typeof saved === 'number' ? saved : 0,
    ...(task.error ? { error: task.error } : {}),
  };
}
