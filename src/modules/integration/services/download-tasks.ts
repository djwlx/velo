import { taskExecutor } from '../../task/executor.js';
import { TASK_TYPE } from '../../task/types.js';
import type { PicDownloadFolderExtra } from '../../task/types.js';
import { downloadSeriesFolder } from './download.js';

export function registerPicDownloadTaskHandlers(): void {
  taskExecutor.register(TASK_TYPE.picDownloadFolder, async ({ task, updateProgress }) => {
    const extra = task.extra as unknown as PicDownloadFolderExtra;
    const result = await downloadSeriesFolder(
      { provider: extra.provider, seriesId: extra.seriesId },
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
