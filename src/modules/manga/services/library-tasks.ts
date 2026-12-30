import { taskExecutor } from '../../task/executor.js';
import { TASK_TYPE } from '../../task/types.js';
import type { MangaDownloadSeriesExtra } from '../../task/types.js';
import { downloadMangaSeries } from './library.js';

export function registerMangaTaskHandlers(): void {
  taskExecutor.register(TASK_TYPE.mangaDownloadSeries, async ({ task, updateProgress }) => {
    const extra = task.extra as unknown as MangaDownloadSeriesExtra;
    const localSeriesId =
      extra.localSeriesId ||
      (extra.provider && extra.seriesId ? `${extra.provider}:${extra.seriesId}` : '');
    const result = await downloadMangaSeries(
      {
        localSeriesId,
        ...(extra.quality ? { quality: extra.quality } : {}),
      },
      (progress) => {
        updateProgress({
          current: progress.current,
          total: progress.total,
          message: progress.message,
        });
      },
    );
    return { ...result };
  });
}
