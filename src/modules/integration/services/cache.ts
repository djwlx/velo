import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import { findPicProvider, picProviders } from '../providers/index.js';
import {
  getExternalFileCounts,
  hasExternalFilesForDate,
  savePicSeries,
} from '../repositories/external-files.js';
import type { PicItem, PicProvider, ProviderPic } from '../types.js';
import {
  addDays,
  addMonths,
  dateStringToDate,
  diffDaysInclusive,
  isValidDateString,
  todayDateString,
} from '../utils/cache-dates.js';
import {
  addCacheCoveredDay,
  isCacheDayCovered,
  listAllCacheRanges,
} from './cache-ranges.js';
import {
  createTaskBatch,
  getLatestTaskBatch,
  hasActiveTask,
  summarizeTaskBatch,
} from '../../task/service.js';
import { isTerminalTaskStatus, TASK_TYPE } from '../../task/types.js';
import type { TaskDto } from '../../task/types.js';

export type CachePreset = 'custom' | 'previousWeek' | 'previousThreeMonths';

export type CacheJobState = 'running' | 'done' | 'failed';

export type CacheJobProgress = {
  provider: string;
  state: CacheJobState;
  startDate: string;
  endDate: string;
  currentDate: string | null;
  processedDays: number;
  totalDays: number;
  cachedItems: number;
  startedAt: number;
  finishedAt?: number;
  error?: string;
};

export type ProviderCacheRange = {
  startDate: string;
  endDate: string;
};

export type ProviderCacheStats = {
  provider: string;
  cachedCount: number;
  localCount: number;
  taggedCount: number;
  ranges: ProviderCacheRange[];
  cachedFrom: string | null;
  cachedTo: string | null;
};

export type StartProviderCacheResult =
  | { ok: true; job: CacheJobProgress }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

const CACHE_TASK_TYPES = [
  TASK_TYPE.picCacheFetchDay,
  TASK_TYPE.picCacheSaveDay,
] as const;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function taskDate(task: TaskDto): string {
  return typeof task.extra.date === 'string' ? task.extra.date : '';
}

function mapCacheJob(tasks: TaskDto[]): CacheJobProgress {
  const fetchTasks = tasks.filter((task) => task.type === TASK_TYPE.picCacheFetchDay);
  const saveTasks = tasks.filter((task) => task.type === TASK_TYPE.picCacheSaveDay);
  const dates = fetchTasks.map(taskDate).filter(Boolean).sort();
  const provider =
    typeof tasks[0]?.extra.provider === 'string' ? tasks[0].extra.provider : tasks[0]?.scope ?? '';
  const processedDays = fetchTasks.filter((task) => isTerminalTaskStatus(task.status)).length;
  const cachedItems = saveTasks.reduce((sum, task) => {
    const saved = task.result?.saved;
    return sum + (typeof saved === 'number' ? saved : 0);
  }, 0);
  const runningFetch = fetchTasks.find((task) => task.status === 'running');
  const pendingFetch = fetchTasks.find((task) => task.status === 'pending');
  const lastFetch = fetchTasks.at(-1);
  const currentDate =
    runningFetch
      ? taskDate(runningFetch)
      : pendingFetch
        ? taskDate(pendingFetch)
        : lastFetch
          ? taskDate(lastFetch)
          : null;
  const summary = summarizeTaskBatch(tasks);

  return {
    provider,
    state: summary.state,
    startDate: dates[0] ?? '',
    endDate: dates.at(-1) ?? '',
    currentDate: currentDate || null,
    processedDays,
    totalDays: fetchTasks.length,
    cachedItems,
    startedAt: summary.startedAt,
    ...(summary.finishedAt !== null ? { finishedAt: summary.finishedAt } : {}),
    ...(summary.error ? { error: summary.error } : {}),
  };
}

function getCacheJob(providerKey: string): CacheJobProgress | null {
  const batch = getLatestTaskBatch(CACHE_TASK_TYPES, providerKey);
  return batch ? mapCacheJob(batch.tasks) : null;
}

function providerRanges(providerKey: string): ProviderCacheRange[] {
  const cachedCount =
    getExternalFileCounts().find((row) => row.source === providerKey)?.cachedCount ?? 0;
  if (cachedCount === 0) return [];
  return listAllCacheRanges()
    .filter((row) => row.source === providerKey)
    .map((row) => ({ startDate: row.startDate, endDate: row.endDate }));
}

export function listProviderCacheStats(): ProviderCacheStats[] {
  const counts = new Map(
    getExternalFileCounts().map((row) => [
      row.source,
      {
        cachedCount: row.cachedCount,
        localCount: row.localCount,
        taggedCount: row.taggedCount,
      },
    ]),
  );
  const rangesBySource = new Map<string, ProviderCacheRange[]>();
  for (const row of listAllCacheRanges()) {
    const ranges = rangesBySource.get(row.source) ?? [];
    ranges.push({ startDate: row.startDate, endDate: row.endDate });
    rangesBySource.set(row.source, ranges);
  }

  return picProviders.map((provider) => {
    const count = counts.get(provider.key);
    const ranges = rangesBySource.get(provider.key) ?? [];
    return {
      provider: provider.key,
      cachedCount: count?.cachedCount ?? 0,
      localCount: count?.localCount ?? 0,
      taggedCount: count?.taggedCount ?? 0,
      ranges,
      cachedFrom: ranges.length ? (ranges[0]?.startDate ?? null) : null,
      cachedTo: ranges.length ? (ranges[ranges.length - 1]?.endDate ?? null) : null,
    };
  });
}

function resolvePresetRange(
  providerKey: string,
  preset: CachePreset,
): { startDate: string; endDate: string } | null {
  const ranges = providerRanges(providerKey);
  const earliestStart = ranges.length
    ? ranges.reduce(
        (earliest, range) => (range.startDate < earliest ? range.startDate : earliest),
        ranges[0]?.startDate ?? '',
      )
    : null;
  const today = todayDateString();

  if (preset === 'previousWeek') {
    if (earliestStart) {
      return {
        startDate: addDays(earliestStart, -7),
        endDate: addDays(earliestStart, -1),
      };
    }
    return { startDate: addDays(today, -6), endDate: today };
  }

  if (preset === 'previousThreeMonths') {
    if (earliestStart) {
      return {
        startDate: addMonths(earliestStart, -3),
        endDate: addDays(earliestStart, -1),
      };
    }
    return { startDate: addMonths(today, -3), endDate: today };
  }

  return null;
}

async function fetchProviderDayWithRetry(
  provider: PicProvider,
  date: string,
): Promise<ProviderPic[]> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      return await provider.listByDate(date);
    } catch (error) {
      lastError = error;
      if (attempt < 2) await sleep(1_000);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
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
      // 缓存任务按天遍历，统一使用该缓存日期，避免站点时区导致日期跨天。
      publishedAt: dateStringToDate(date),
    };
    savePicSeries(item);
    saved += 1;
  }
  return saved;
}

export async function fetchProviderCacheDay(input: {
  provider: string;
  date: string;
  force: boolean;
}): Promise<{ skipped: boolean; pics: ProviderPic[] }> {
  const provider = findPicProvider(input.provider);
  if (!provider) throw new Error(`未知图源：${input.provider}`);
  if (
    !input.force &&
    isCacheDayCovered(provider.key, input.date) &&
    hasExternalFilesForDate(provider.key, input.date)
  ) {
    return { skipped: true, pics: [] };
  }
  return { skipped: false, pics: await fetchProviderDayWithRetry(provider, input.date) };
}

export function saveProviderCacheDay(input: {
  provider: string;
  date: string;
  pics: ProviderPic[];
}): number {
  const provider = findPicProvider(input.provider);
  if (!provider) throw new Error(`未知图源：${input.provider}`);
  const saved = cacheProviderPicsForDate(provider, input.date, input.pics);
  addCacheCoveredDay(provider.key, input.date);
  return saved;
}

export function startProviderCache(input: {
  provider?: string;
  preset?: string;
  startDate?: string;
  endDate?: string;
  force?: boolean;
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

  const preset = (input.preset?.trim() || 'custom') as CachePreset;
  if (!['custom', 'previousWeek', 'previousThreeMonths'].includes(preset)) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }

  let range: { startDate: string; endDate: string } | null = null;
  if (preset === 'custom') {
    const startDate = input.startDate?.trim() ?? '';
    const endDate = input.endDate?.trim() ?? '';
    if (!isValidDateString(startDate) || !isValidDateString(endDate) || startDate > endDate) {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'cacheDateRangeInvalid',
      };
    }
    range = { startDate, endDate };
  } else {
    range = resolvePresetRange(provider.key, preset);
  }
  if (!range) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'cacheDateRangeInvalid',
    };
  }

  if (hasActiveTask(CACHE_TASK_TYPES, provider.key)) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'providerCacheRunning',
    };
  }

  const force = Boolean(input.force);
  const totalDays = diffDaysInclusive(range.startDate, range.endDate);
  const dates = Array.from({ length: totalDays }, (_, index) =>
    addDays(range.endDate, -index),
  );
  const batch = createTaskBatch({
    scope: provider.key,
    tasks: dates.flatMap((date) => {
      const fetchKey = `fetch:${date}`;
      return [
        {
          key: fetchKey,
          type: TASK_TYPE.picCacheFetchDay,
          title: `获取 ${provider.name} ${date} 的合集`,
          extra: { provider: provider.key, date, force },
        },
        {
          type: TASK_TYPE.picCacheSaveDay,
          title: `写入 ${provider.name} ${date} 的合集`,
          extra: { provider: provider.key, date },
          dependsOnKey: fetchKey,
        },
      ];
    }),
  });

  rootLogger.info(
    {
      batchId: batch.batchId,
      provider: provider.key,
      startDate: range.startDate,
      endDate: range.endDate,
      totalDays,
    },
    'provider cache tasks created',
  );

  return { ok: true, job: mapCacheJob(batch.tasks) };
}

export async function waitForProviderCacheJob(
  providerKey: string,
): Promise<CacheJobProgress | null> {
  while (true) {
    const job = getCacheJob(providerKey);
    if (!job || job.state !== 'running') return job;
    await sleep(500);
  }
}
