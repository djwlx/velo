import { t } from '../../../i18n/index.js';
import { hasActiveTask } from '../../task/service.js';
import { TASK_TYPE } from '../../task/types.js';
import {
  getMangaSeriesByLocalSeriesId,
  listMangaRowsByLocalSeries,
  listMangaSeriesLinks,
  parseMangaDownloadedChapters,
  updateMangaSeriesUpdatePending,
} from '../repositories/library.js';
import type { MangaRow, MangaSeriesRow } from '../schema.js';
import type { MangaProviderKey } from '../types.js';
import {
  createMangaDownloadTask,
  mangaSeriesTaskScope,
  MangaDownloadPreparationError,
  prepareMangaSourceDownload,
} from './library.js';
import {
  getMangaDownloadQualities,
  getMangaProviderChapters,
  getMangaProviderName,
  isMangaProviderKey,
  isProviderReady,
  isSupportedMangaQuality,
} from './providers.js';

export type MangaFollowUpdateChapter = {
  id: string;
  title: string;
  index: number;
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
};

export type MangaFollowUpdateSource = {
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
  newChapterCount: number;
};

export type MangaFollowUpdateCheckItem = {
  followId: string;
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
  title: string;
  quality: string;
  newChapterCount: number;
  newChapters: MangaFollowUpdateChapter[];
  sources: MangaFollowUpdateSource[];
};

export type MangaFollowUpdateFailure = {
  followId: string;
  provider: string;
  seriesId: string;
  title: string;
  message: string;
};

export type MangaFollowUpdateCheckResult = {
  checked: number;
  skipped: number;
  updates: MangaFollowUpdateCheckItem[];
  failures: MangaFollowUpdateFailure[];
};

export type MangaFollowUpdateTarget = {
  followId: string;
  chapterIds?: string[];
};

export type MangaFollowUpdateStartResult = {
  started: Array<{
    followId: string;
    provider: MangaProviderKey;
    seriesId: string;
    title: string;
    batchId: string;
    taskId: string;
  }>;
  failed: Array<{
    followId: string;
    provider: string;
    seriesId: string;
    title: string;
    message: string;
  }>;
};

const CHECK_CONCURRENCY = 3;
const UPDATE_CONCURRENCY = 3;

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const run = async (): Promise<void> => {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return results;
}

function storedFollowQuality(series: MangaSeriesRow): string | undefined {
  try {
    const parsed = JSON.parse(series.metadata) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
    const value = (parsed as Record<string, unknown>).followQuality;
    return typeof value === 'string' ? value : undefined;
  } catch {
    return undefined;
  }
}

function preferredQuality(provider: MangaProviderKey, series: MangaSeriesRow): string {
  const rows = listMangaRowsByLocalSeries(series.localSeriesId).filter(
    (row) => row.origin !== 'local' && row.provider !== 'local',
  );
  const stored = storedFollowQuality(series);
  if (stored && isSupportedMangaQuality(provider, stored)) return stored;
  const doneRow = rows.find(
    (row) => row.downloadStatus === 'done' && isSupportedMangaQuality(provider, row.quality),
  );
  if (doneRow) return doneRow.quality;
  const existingRow = rows.find((row) => isSupportedMangaQuality(provider, row.quality));
  if (existingRow) return existingRow.quality;
  return getMangaDownloadQualities(provider)[0]?.value ?? 'original';
}

function managedRowsOf(series: MangaSeriesRow): MangaRow[] {
  return listMangaRowsByLocalSeries(series.localSeriesId).filter(
    (row) => row.origin !== 'local' && row.provider !== 'local',
  );
}

export async function checkMangaFollowUpdates(
  options: { signal?: AbortSignal; followId?: string } = {},
): Promise<MangaFollowUpdateCheckResult> {
  const { signal, followId } = options;
  const sourceList = listMangaSeriesLinks(followId);
  const results = await mapWithConcurrency(sourceList, CHECK_CONCURRENCY, async (item) => {
    if (!isMangaProviderKey(item.provider)) {
      return { skipped: true };
    }
    const provider = item.provider;
    if (!isProviderReady(provider)) {
      return {
        failure: {
          followId: item.localSeriesId,
          provider,
          seriesId: item.seriesId,
          title: item.title,
          message: t('mangaProviderNotConfigured'),
        },
      };
    }
    try {
      const series = getMangaSeriesByLocalSeriesId(item.localSeriesId);
      if (!series) return { skipped: true };
      const downloadedIds = new Set(
        parseMangaDownloadedChapters(series.downloadedChapters).map((chapter) => chapter.id),
      );
      for (const row of managedRowsOf(series)) {
        if (row.downloadStatus === 'done') downloadedIds.add(row.chapterId);
      }
      const chapters = await getMangaProviderChapters(provider, item.seriesId, {
        ...(signal ? { signal } : {}),
      });
      const newChapters = chapters
        .filter((chapter) => !downloadedIds.has(chapter.id))
        .sort((a, b) => a.index - b.index || a.id.localeCompare(b.id));
      if (!newChapters.length) return {};
      const providerName = getMangaProviderName(provider);
      return {
        contribution: {
          followId: item.localSeriesId,
          provider,
          providerName,
          seriesId: item.seriesId,
          title: series.seriesTitle || item.title,
          quality: preferredQuality(provider, series),
          newChapterCount: newChapters.length,
          newChapters: newChapters.map((chapter) => ({
            id: chapter.id,
            title: chapter.title,
            index: chapter.index,
            provider,
            providerName,
            seriesId: item.seriesId,
          })),
        },
      };
    } catch (error) {
      return {
        failure: {
          followId: item.localSeriesId,
          provider,
          seriesId: item.seriesId,
          title: item.title,
          message: error instanceof Error ? error.message.slice(0, 300) : '检查更新失败',
        },
      };
    }
  });

  const updatesByFollow = new Map<string, MangaFollowUpdateCheckItem>();
  const failures: MangaFollowUpdateFailure[] = [];
  const failedFollows = new Set<string>();
  let skipped = 0;
  for (const result of results) {
    if (result.skipped) skipped += 1;
    if (result.failure) {
      failures.push(result.failure);
      failedFollows.add(result.failure.followId);
    }
    if (!result.contribution) continue;
    const contribution = result.contribution;
    let item = updatesByFollow.get(contribution.followId);
    if (!item) {
      item = {
        followId: contribution.followId,
        provider: contribution.provider,
        providerName: contribution.providerName,
        seriesId: contribution.seriesId,
        title: contribution.title,
        quality: contribution.quality,
        newChapterCount: 0,
        newChapters: [],
        sources: [],
      };
      updatesByFollow.set(contribution.followId, item);
    }
    item.newChapterCount += contribution.newChapterCount;
    item.newChapters.push(...contribution.newChapters);
    item.sources.push({
      provider: contribution.provider,
      providerName: contribution.providerName,
      seriesId: contribution.seriesId,
      newChapterCount: contribution.newChapterCount,
    });
  }
  for (const source of sourceList) {
    if (failedFollows.has(source.localSeriesId)) continue;
    updateMangaSeriesUpdatePending(source.localSeriesId, updatesByFollow.has(source.localSeriesId));
  }
  return {
    checked: sourceList.length,
    skipped,
    updates: [...updatesByFollow.values()],
    failures,
  };
}

export async function startMangaFollowUpdates(
  targets: readonly MangaFollowUpdateTarget[],
): Promise<MangaFollowUpdateStartResult> {
  const results = await mapWithConcurrency(targets, UPDATE_CONCURRENCY, async (target) => {
    const series = getMangaSeriesByLocalSeriesId(target.followId);
    if (!series) {
      return {
        failed: {
          followId: target.followId,
          provider: 'local',
          seriesId: target.followId,
          title: target.followId,
          message: t('mangaLibrarySeriesNotFound'),
        },
      };
    }
    const title = series.seriesTitle || series.localSeriesId;
    const providerKey: string = series.linkProvider ?? 'local';
    if (hasActiveTask(TASK_TYPE.mangaDownloadSeries, mangaSeriesTaskScope(target.followId))) {
      return {
        failed: {
          followId: target.followId,
          provider: providerKey,
          seriesId: series.linkSeriesId ?? target.followId,
          title,
          message: t('mangaDownloadRunning'),
        },
      };
    }
    if (!series.linkProvider || !series.linkSeriesId || !isMangaProviderKey(series.linkProvider)) {
      return {
        failed: {
          followId: target.followId,
          provider: providerKey,
          seriesId: series.linkSeriesId ?? target.followId,
          title,
          message: t('mangaSourceNotLinked'),
        },
      };
    }
    const provider = series.linkProvider;
    const seriesId = series.linkSeriesId;
    if (!isProviderReady(provider)) {
      return {
        failed: {
          followId: target.followId,
          provider,
          seriesId,
          title,
          message: t('mangaProviderNotConfigured'),
        },
      };
    }
    const quality = preferredQuality(provider, series);
    try {
      await prepareMangaSourceDownload({
        provider,
        seriesId,
        quality,
        targetLocalSeriesId: target.followId,
        ...(target.chapterIds?.length ? { chapterIds: target.chapterIds } : {}),
      });
    } catch (error) {
      return {
        failed: {
          followId: target.followId,
          provider,
          seriesId,
          title,
          message:
            error instanceof MangaDownloadPreparationError
              ? t(error.messageKey)
              : error instanceof Error
                ? error.message.slice(0, 300)
                : '启动更新任务失败',
        },
      };
    }
    updateMangaSeriesUpdatePending(target.followId, false);
    const task = createMangaDownloadTask({
      localSeriesId: target.followId,
      seriesTitle: title,
      quality,
    });
    return {
      started: {
        followId: target.followId,
        provider,
        seriesId,
        title,
        batchId: task.batchId,
        taskId: task.taskId,
      },
    };
  });

  const started: MangaFollowUpdateStartResult['started'] = [];
  const failed: MangaFollowUpdateStartResult['failed'] = [];
  for (const result of results) {
    if (result.started) started.push(result.started);
    if (result.failed) failed.push(result.failed);
  }
  return { started, failed };
}
