import { taskExecutor } from '../../task/executor.js';
import { TASK_TYPE } from '../../task/types.js';
import type { PicCloudflareUploadExtra } from '../../task/types.js';
import { getExternalFileById } from '../repositories/external-files.js';
import { uploadFavoriteImageToCloudflare } from './cloudflare-upload.js';

export function registerPicCloudflareUploadTaskHandlers(): void {
  taskExecutor.register(TASK_TYPE.picCloudflareUpload, async ({ task, updateProgress }) => {
    const extra = task.extra as unknown as PicCloudflareUploadExtra;
    const row = getExternalFileById(extra.fileId);
    if (!row) throw new Error('图库图片不存在');
    updateProgress({ current: 0, total: 2, message: '准备上传' });
    const cloudflareUrl = await uploadFavoriteImageToCloudflare(row, (message) => {
      updateProgress({ current: 1, total: 2, message });
    });
    updateProgress({ current: 2, total: 2, message: '上传完成' });
    return { fileId: row.id, cloudflareUrl };
  });
}
