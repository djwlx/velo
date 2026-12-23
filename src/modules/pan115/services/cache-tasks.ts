import { taskExecutor } from '../../task/executor.js';
import { TASK_TYPE } from '../../task/types.js';
import type { Pan115CacheExtra } from '../../task/types.js';
import { cachePan115Folder } from './cache-folder.js';

export function registerPan115CacheTaskHandlers(): void {
  taskExecutor.register(TASK_TYPE.pan115Cache, async ({ task, updateProgress }) => {
    const extra = task.extra as unknown as Pan115CacheExtra;
    const result = await cachePan115Folder(extra, (progress) => {
      updateProgress({ current: progress.total, message: progress.message });
    });
    return { ...result };
  });
}
