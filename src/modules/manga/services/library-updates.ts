import { t } from '../../../i18n/index.js';
import { listMangaLibraryUpdateSeries, listMangaRowsBySeries } from '../repositories/library.js';
import type { MangaRow } from '../schema.js';
import type { MangaProviderKey } from '../types.js';
import { startMangaDownload } from './library.js';
import {
  getMangaDownloadQualities,
  getMangaProviderChapters,
  getMangaProviderName,
  isMangaProviderKey,
  isProviderReady,
  isSupportedMangaQuality,
} from './providers.js';

export type MangaLibraryUpdateChapter = {
  id: string;
  title: string;
  index: number;
};

export type MangaLibraryUpdateCheckItem = {
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
  title: string;
  quality: string;
  newChapterCount: number;
  newChapters: MangaLibraryUpdateChapter[];
};

export type MangaLibraryUpdateFailure = {
  provider: string;
  seriesId: string;
  title: string;
  message: string;
};

export type MangaLibraryUpdateCheckResult = {
  checked: number;
  skipped: number;
  updates: MangaLibraryUpdateCheckItem[];
  failures: MangaLibraryUpdateFailure[];
};

export type MangaLibraryUpdateTarget = {
  provider: MangaProviderKey;
  seriesId: string;
  quality?: string;
};

export type MangaLibraryUpdateStartResult = {
  started: Array<{
    provider: MangaProviderKey;
    seriesId: string;
    title: string;
    batchId: string;
    taskId: string;
  }>;
  failed: Array<{
    provider: MangaProviderKey;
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

function preferredQuality(provider: MangaProviderKey, rows: readonly MangaRow[]): string {
  const doneRow = rows.find(
    (row) => row.downloadStatus === 'done' && isSupportedMangaQuality(provider, row.quality),
  );
  if (doneRow) return doneRow.quality;
  const existingRow = rows.find((row) => isSupportedMangaQuality(provider, row.quality));
  if (existingRow) return existingRow.quality;
  return getMangaDownloadQualities(provider)[0]?.value ?? 'original';
}

export async function checkMangaLibraryUpdates(
  signal?: AbortSignal,
): Promise<MangaLibraryUpdateCheckResult> {
  const seriesList = listMangaLibraryUpdateSeries();
  const results = await mapWithConcurrency(seriesList, CHECK_CONCURRENCY, async (item) => {
    if (!isMangaProviderKey(item.provider)) {
      return { skipped: true };
    }
    const provider = item.provider;
    if (!isProviderReady(provider)) {
      return {
        failure: {
          provider,
          seriesId: item.seriesId,
          title: item.title,
          message: t('mangaProviderNotConfigured'),
        },
      };
    }
    try {
      const rows = listMangaRowsBySeries(provider, item.seriesId);
      const existingChapterIds = new Set(rows.map((row) => row.chapterId));
      const chapters = await getMangaProviderChapters(provider, item.seriesId, {
        ...(signal ? { signal } : {}),
      });
      const newChapters = chapters
        .filter((chapter) => !existingChapterIds.has(chapter.id))
        .sort((a, b) => a.index - b.index || a.id.localeCompare(b.id));
      if (!newChapters.length) return {};
      return {
        update: {
          provider,
          providerName: rows[0]?.providerName || getMangaProviderName(provider),
          seriesId: item.seriesId,
          title: item.title,
          quality: preferredQuality(provider, rows),
          newChapterCount: newChapters.length,
          newChapters: newChapters.map((chapter) => ({
            id: chapter.id,
            title: chapter.title,
            index: chapter.index,
          })),
        },
      };
    } catch (error) {
      return {
        failure: {
          provider,
          seriesId: item.seriesId,
          title: item.title,
          message: error instanceof Error ? error.message.slice(0, 300) : '检查更新失败',
        },
      };
    }
  });

  const updates: MangaLibraryUpdateCheckItem[] = [];
  const failures: MangaLibraryUpdateFailure[] = [];
  let skipped = 0;
  for (const result of results) {
    if (result.skipped) skipped += 1;
    if (result.update) updates.push(result.update);
    if (result.failure) failures.push(result.failure);
  }
  return { checked: seriesList.length, skipped, updates, failures };
}

export async function startMangaLibraryUpdates(
  targets: readonly MangaLibraryUpdateTarget[],
): Promise<MangaLibraryUpdateStartResult> {
  const results = await mapWithConcurrency(targets, UPDATE_CONCURRENCY, async (target) => {
    const rows = listMangaRowsBySeries(target.provider, target.seriesId);
    if (!rows.length) {
      return {
        failed: {
          provider: target.provider,
          seriesId: target.seriesId,
          title: target.seriesId,
          message: t('mangaLibrarySeriesNotFound'),
        },
      };
    }
    const title = rows[0]?.seriesTitle || target.seriesId;
    const quality = target.quality ?? preferredQuality(target.provider, rows);
    if (!isSupportedMangaQuality(target.provider, quality)) {
      return {
        failed: {
          provider: target.provider,
          seriesId: target.seriesId,
          title,
          message: t('mangaDownloadInvalidQuality'),
        },
      };
    }
    try {
      const result = await startMangaDownload({
        provider: target.provider,
        seriesId: target.seriesId,
        quality,
      });
      if (!result.ok) {
        return {
          failed: {
            provider: target.provider,
            seriesId: target.seriesId,
            title,
            message: t(result.message),
          },
        };
      }
      return {
        started: {
          provider: target.provider,
          seriesId: target.seriesId,
          title: result.seriesTitle,
          batchId: result.batchId,
          taskId: result.taskId,
        },
      };
    } catch (error) {
      return {
        failed: {
          provider: target.provider,
          seriesId: target.seriesId,
          title,
          message: error instanceof Error ? error.message.slice(0, 300) : '启动更新任务失败',
        },
      };
    }
  });

  const started: MangaLibraryUpdateStartResult['started'] = [];
  const failed: MangaLibraryUpdateStartResult['failed'] = [];
  for (const result of results) {
    if (result.started) started.push(result.started);
    if (result.failed) failed.push(result.failed);
  }
  return { started, failed };
}
