import { taskExecutor } from '../../task/executor.js';
import { TASK_TYPE } from '../../task/types.js';
import type { PicTagFolderExtra } from '../../task/types.js';
import { tagSeriesFolder } from './tagging.js';

export function registerPicTagTaskHandlers(): void {
  taskExecutor.register(TASK_TYPE.picTagFolder, async ({ task, updateProgress }) => {
    const extra = task.extra as unknown as PicTagFolderExtra;
    updateProgress({ current: 0, total: 1, message: '准备打标签' });
    const tags = await tagSeriesFolder(extra, (step) => {
      updateProgress({ message: step });
    });
    return { tags };
  });
}
