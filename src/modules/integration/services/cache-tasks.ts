import { taskExecutor } from '../../task/executor.js';
import { getTaskById } from '../../task/service.js';
import { TASK_TYPE } from '../../task/types.js';
import type {
  PicCacheFetchDayExtra,
  PicCacheSaveDayExtra,
} from '../../task/types.js';
import { fetchProviderCacheDay, saveProviderCacheDay } from './cache.js';
import type { ProviderPic } from '../types.js';

export function registerPicCacheTaskHandlers(): void {
  taskExecutor.register(TASK_TYPE.picCacheFetchDay, async ({ task, updateProgress }) => {
    const extra = task.extra as unknown as PicCacheFetchDayExtra;
    updateProgress({ current: 0, total: 1, message: `获取 ${extra.date} 的合集` });
    const result = await fetchProviderCacheDay({
      provider: extra.provider,
      date: extra.date,
      force: extra.force,
    });
    if (result.skipped) {
      updateProgress({ current: 1, total: 1, message: '已覆盖，跳过获取' });
      return { skipped: true, pics: [] };
    }
    updateProgress({
      current: 1,
      total: 1,
      message: `获取到 ${result.pics.length} 个合集`,
    });
    return { pics: result.pics };
  });

  taskExecutor.register(TASK_TYPE.picCacheSaveDay, async ({ task, updateProgress }) => {
    const extra = task.extra as unknown as PicCacheSaveDayExtra;
    const dependency = task.dependsOnId ? getTaskById(task.dependsOnId) : null;
    const fetchResult = dependency?.result;
    if (fetchResult?.skipped === true) {
      updateProgress({ current: 1, total: 1, message: '已覆盖，跳过写入' });
      return { saved: 0, skipped: true };
    }
    const pics = Array.isArray(fetchResult?.pics) ? (fetchResult.pics as ProviderPic[]) : [];
    const total = Math.max(pics.length, 1);
    updateProgress({ current: 0, total, message: `写入 ${pics.length} 个合集` });
    const saved = saveProviderCacheDay({
      provider: extra.provider,
      date: extra.date,
      pics,
    });
    updateProgress({ current: total, total, message: `已写入 ${saved} 个合集` });
    return { saved, total: pics.length };
  });
}
