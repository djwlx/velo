import { t } from '../../../i18n/index.js';
import { hasActiveTask } from '../../task/service.js';
import { TASK_TYPE } from '../../task/types.js';
import {
  listMangaAssociations,
  listMangaLibraryUpdateSources,
  listMangaRowsByLocalSeries,
  listMangaRowsByLocalSeriesSource,
} from '../repositories/library.js';
import type { MangaRow } from '../schema.js';
import type { MangaProviderKey } from '../types.js';
import { buildChapterMatchKeys, matchesChapterKeys } from '../utils/chapter-match.js';
import { selectCanonicalMangaRow } from '../utils/series.js';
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

export type MangaLibraryUpdateChapter = {
  id: string;
  title: string;
  index: number;
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
};

export type MangaLibraryUpdateSource = {
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
  newChapterCount: number;
};

export type MangaLibraryUpdateCheckItem = {
  localSeriesId: string;
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
  title: string;
  quality: string;
  newChapterCount: number;
  newChapters: MangaLibraryUpdateChapter[];
  sources: MangaLibraryUpdateSource[];
};

export type MangaLibraryUpdateFailure = {
  localSeriesId: string;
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
  localSeriesId: string;
};

export type MangaLibraryUpdateStartResult = {
  started: Array<{
    localSeriesId: string;
    provider: MangaProviderKey;
    seriesId: string;
    title: string;
    batchId: string;
    taskId: string;
  }>;
  failed: Array<{
    localSeriesId: string;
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
  options: { signal?: AbortSignal; localSeriesId?: string } = {},
): Promise<MangaLibraryUpdateCheckResult> {
  const { signal, localSeriesId } = options;
  const sourceList = listMangaLibraryUpdateSources(localSeriesId);
  const results = await mapWithConcurrency(sourceList, CHECK_CONCURRENCY, async (item) => {
    if (!isMangaProviderKey(item.provider)) {
      return { skipped: true };
    }
    const provider = item.provider;
    if (!isProviderReady(provider)) {
      return {
        failure: {
          localSeriesId: item.localSeriesId,
          provider,
          seriesId: item.seriesId,
          title: item.title,
          message: t('mangaProviderNotConfigured'),
        },
      };
    }
    try {
      const rows = listMangaRowsByLocalSeriesSource(item.localSeriesId, provider, item.seriesId);
      const allRows = listMangaRowsByLocalSeries(item.localSeriesId);
      const existingChapterIds = new Set(rows.map((row) => row.chapterId));
      const localRows = allRows.filter((row) => row.origin === 'local' || row.provider === 'local');
      const localMatchKeys = buildChapterMatchKeys(
        localRows.flatMap((row) => [
          row.chapterTitle,
          row.localPath ? (row.localPath.replaceAll('\\', '/').split('/').at(-1) ?? '') : '',
        ]),
      );
      const chapters = await getMangaProviderChapters(provider, item.seriesId, {
        ...(signal ? { signal } : {}),
      });
      const newChapters = chapters
        .filter(
          (chapter) =>
            !existingChapterIds.has(chapter.id) &&
            !(localMatchKeys.size > 0 && matchesChapterKeys(localMatchKeys, [chapter.title])),
        )
        .sort((a, b) => a.index - b.index || a.id.localeCompare(b.id));
      if (!newChapters.length) return {};
      const providerName = rows[0]?.providerName || getMangaProviderName(provider);
      return {
        contribution: {
          localSeriesId: item.localSeriesId,
          provider,
          providerName,
          seriesId: item.seriesId,
          title: rows[0]?.seriesTitle || item.title,
          quality: preferredQuality(provider, rows),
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
          localSeriesId: item.localSeriesId,
          provider,
          seriesId: item.seriesId,
          title: item.title,
          message: error instanceof Error ? error.message.slice(0, 300) : '检查更新失败',
        },
      };
    }
  });

  const updatesBySeries = new Map<string, MangaLibraryUpdateCheckItem>();
  const failures: MangaLibraryUpdateFailure[] = [];
  let skipped = 0;
  for (const result of results) {
    if (result.skipped) skipped += 1;
    if (result.failure) failures.push(result.failure);
    if (!result.contribution) continue;
    const contribution = result.contribution;
    let item = updatesBySeries.get(contribution.localSeriesId);
    if (!item) {
      item = {
        localSeriesId: contribution.localSeriesId,
        provider: contribution.provider,
        providerName: contribution.providerName,
        seriesId: contribution.seriesId,
        title: contribution.title,
        quality: contribution.quality,
        newChapterCount: 0,
        newChapters: [],
        sources: [],
      };
      updatesBySeries.set(contribution.localSeriesId, item);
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
  return {
    checked: sourceList.length,
    skipped,
    updates: [...updatesBySeries.values()],
    failures,
  };
}

export async function startMangaLibraryUpdates(
  targets: readonly MangaLibraryUpdateTarget[],
): Promise<MangaLibraryUpdateStartResult> {
  const results = await mapWithConcurrency(targets, UPDATE_CONCURRENCY, async (target) => {
    const rows = listMangaRowsByLocalSeries(target.localSeriesId);
    const firstRow = rows[0];
    if (!firstRow) {
      return {
        failed: {
          localSeriesId: target.localSeriesId,
          provider: 'local',
          seriesId: target.localSeriesId,
          title: target.localSeriesId,
          message: t('mangaLibrarySeriesNotFound'),
        },
      };
    }
    const canonical = selectCanonicalMangaRow(rows) ?? firstRow;
    const title = canonical.seriesTitle || canonical.seriesId;
    const providerKey: string = canonical.provider;
    if (hasActiveTask(TASK_TYPE.mangaDownloadSeries, mangaSeriesTaskScope(target.localSeriesId))) {
      return {
        failed: {
          localSeriesId: target.localSeriesId,
          provider: providerKey,
          seriesId: canonical.seriesId,
          title,
          message: t('mangaDownloadRunning'),
        },
      };
    }
    const sourceMap = new Map<string, { provider: MangaProviderKey; seriesId: string }>();
    for (const association of listMangaAssociations(target.localSeriesId)) {
      if (!isMangaProviderKey(association.provider)) continue;
      const key = `${association.provider}:${association.providerSeriesId}`;
      if (!sourceMap.has(key)) {
        sourceMap.set(key, {
          provider: association.provider,
          seriesId: association.providerSeriesId,
        });
      }
    }
    if (!sourceMap.size) {
      return {
        failed: {
          localSeriesId: target.localSeriesId,
          provider: providerKey,
          seriesId: canonical.seriesId,
          title,
          message: t('mangaSourceNotLinked'),
        },
      };
    }
    let preparedCount = 0;
    let lastError = '';
    let firstSource = sourceMap.values().next().value as
      | { provider: MangaProviderKey; seriesId: string }
      | undefined;
    for (const source of sourceMap.values()) {
      if (!firstSource) firstSource = source;
      if (!isProviderReady(source.provider)) {
        lastError ||= t('mangaProviderNotConfigured');
        continue;
      }
      const sourceRows = listMangaRowsByLocalSeriesSource(
        target.localSeriesId,
        source.provider,
        source.seriesId,
      );
      try {
        await prepareMangaSourceDownload({
          provider: source.provider,
          seriesId: source.seriesId,
          quality: preferredQuality(source.provider, sourceRows),
          targetLocalSeriesId: target.localSeriesId,
        });
        preparedCount += 1;
      } catch (error) {
        lastError ||=
          error instanceof MangaDownloadPreparationError
            ? t(error.messageKey)
            : error instanceof Error
              ? error.message.slice(0, 300)
              : '启动更新任务失败';
      }
    }
    if (!preparedCount) {
      return {
        failed: {
          localSeriesId: target.localSeriesId,
          provider: firstSource?.provider ?? providerKey,
          seriesId: firstSource?.seriesId ?? canonical.seriesId,
          title,
          message: lastError || '启动更新任务失败',
        },
      };
    }
    const task = createMangaDownloadTask({
      localSeriesId: target.localSeriesId,
      seriesTitle: title,
      quality: 'original',
    });
    return {
      started: {
        localSeriesId: target.localSeriesId,
        provider: firstSource?.provider ?? 'jmcomic',
        seriesId: firstSource?.seriesId ?? canonical.seriesId,
        title,
        batchId: task.batchId,
        taskId: task.taskId,
      },
    };
  });

  const started: MangaLibraryUpdateStartResult['started'] = [];
  const failed: MangaLibraryUpdateStartResult['failed'] = [];
  for (const result of results) {
    if (result.started) started.push(result.started);
    if (result.failed) failed.push(result.failed);
  }
  return { started, failed };
}
