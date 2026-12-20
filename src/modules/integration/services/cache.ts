import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { isRunning, runExclusive } from '../../../libs/async-lock.js';
import { rootLogger } from '../../../libs/logger.js';
import {
  addDays,
  addMonths,
  dateStringToDate,
  diffDaysInclusive,
  isValidDateString,
  todayDateString,
} from '../cache-dates.js';
import { findPicProvider, picProviders } from '../providers/index.js';
import {
  addCacheCoveredDay,
  isCacheDayCovered,
  listAllCacheRanges,
} from '../repositories/cache-ranges.js';
import {
  getExternalFileCounts,
  hasExternalFilesForDate,
  savePicSeries,
} from '../repositories/external-files.js';
import type { PicItem, PicProvider, ProviderPic } from '../types.js';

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
  job: CacheJobProgress | null;
};

export type StartProviderCacheResult =
  | { ok: true; job: CacheJobProgress }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

const cacheJobs = new Map<string, CacheJobProgress>();

function cacheLockKey(providerKey: string): string {
  return `integration-pic-cache:${providerKey}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getCacheJob(providerKey: string): CacheJobProgress | null {
  const job = cacheJobs.get(providerKey);
  return job ? { ...job } : null;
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
      job: getCacheJob(provider.key),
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

async function fetchDayWithRetry(
  provider: PicProvider,
  date: string,
): Promise<Awaited<ReturnType<PicProvider['listByDate']>>> {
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

async function runCacheJob(
  provider: PicProvider,
  job: CacheJobProgress,
  force = false,
): Promise<void> {
  for (let offset = 0; offset < job.totalDays; offset += 1) {
    const date = addDays(job.endDate, -offset);
    job.currentDate = date;
    if (
      force ||
      !isCacheDayCovered(provider.key, date) ||
      !hasExternalFilesForDate(provider.key, date)
    ) {
      const pics = await fetchDayWithRetry(provider, date);
      job.cachedItems += cacheProviderPicsForDate(provider, date, pics);
      addCacheCoveredDay(provider.key, date);
    }
    job.processedDays = offset + 1;
  }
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

  if (isRunning(cacheLockKey(provider.key))) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'providerCacheRunning',
    };
  }

  const job: CacheJobProgress = {
    provider: provider.key,
    state: 'running',
    startDate: range.startDate,
    endDate: range.endDate,
    currentDate: range.endDate,
    processedDays: 0,
    totalDays: diffDaysInclusive(range.startDate, range.endDate),
    cachedItems: 0,
    startedAt: Date.now(),
  };
  cacheJobs.set(provider.key, job);

  void runExclusive(async () => {
    try {
      await runCacheJob(provider, job, Boolean(input.force));
      job.state = 'done';
      job.finishedAt = Date.now();
      rootLogger.info(
        {
          provider: provider.key,
          startDate: job.startDate,
          endDate: job.endDate,
          totalDays: job.totalDays,
          cachedItems: job.cachedItems,
        },
        'provider cache job done',
      );
    } catch (error) {
      job.state = 'failed';
      job.error = error instanceof Error ? error.message : String(error);
      job.finishedAt = Date.now();
      rootLogger.error(
        { err: error, provider: provider.key, currentDate: job.currentDate },
        'provider cache job failed',
      );
    }
  }, cacheLockKey(provider.key));

  return { ok: true, job: { ...job } };
}

export async function waitForProviderCacheJob(
  providerKey: string,
): Promise<CacheJobProgress | null> {
  while (true) {
    const job = cacheJobs.get(providerKey);
    if (!job || job.state !== 'running') return job ? { ...job } : null;
    await sleep(500);
  }
}
