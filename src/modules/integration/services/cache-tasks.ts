import { taskExecutor } from '../../task/executor.js';
import { TASK_TYPE } from '../../task/types.js';
import type { PicProviderCacheExtra } from '../../task/types.js';
import { cacheProviderLatest } from './cache.js';

export function registerPicCacheTaskHandlers(): void {
  taskExecutor.register(TASK_TYPE.picProviderCache, async ({ task, updateProgress }) => {
    const extra = task.extra as unknown as PicProviderCacheExtra;
    updateProgress({ message: `获取 ${extra.provider} 最新 ${extra.limit} 个系列` });
    const result = await cacheProviderLatest(extra);
    updateProgress({
      current: result.fetched,
      total: result.fetched,
      message: `已保存 ${result.saved} 个系列，跳过 ${result.skipped} 个系列`,
    });
    return { ...result };
  });
}
