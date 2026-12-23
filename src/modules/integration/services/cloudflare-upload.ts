import path from 'node:path';

import { rootLogger } from '../../../libs/logger.js';
import {
  isCloudflareImageUploadConfigured,
  uploadCloudflareImage,
} from '../../cloudflare-image/services/upload.js';
import { createTaskBatch, hasActiveTask } from '../../task/service.js';
import { TASK_TYPE } from '../../task/types.js';
import type { TaskBatchItemInput } from '../../task/types.js';
import type { CachedPicRow } from '../repositories/external-files.js';
import { updateGalleryImageCloudflareUrl } from '../repositories/gallery.js';
import { ensureExternalFileLocal } from './external-file.js';
import { readLocalImageBytes } from './local-files.js';

const CLOUDFLARE_UPLOAD_TASK_TYPES = [TASK_TYPE.picCloudflareUpload] as const;

type CloudflareUploadCandidate = Pick<CachedPicRow, 'id' | 'title' | 'cloudflareImageUrl'>;

function uploadTaskInput(row: CloudflareUploadCandidate): TaskBatchItemInput {
  return {
    type: TASK_TYPE.picCloudflareUpload,
    title: `上传喜欢图片：${row.title.trim() || `图片 ${row.id}`}`,
    scope: `file:${row.id}`,
    extra: {
      fileId: row.id,
      title: row.title.trim(),
    },
  };
}

export function enqueueFavoriteCloudflareUpload(row: CachedPicRow): void {
  const existingUrl = row.cloudflareImageUrl?.trim();
  if (existingUrl || !isCloudflareImageUploadConfigured()) return;
  const scope = `file:${row.id}`;
  if (hasActiveTask(CLOUDFLARE_UPLOAD_TASK_TYPES, scope)) return;
  try {
    createTaskBatch({
      scope: 'favorite-cloudflare-upload',
      tasks: [uploadTaskInput(row)],
    });
  } catch (error) {
    rootLogger.error({ err: error, fileId: row.id }, '创建 Cloudflare Image 上传任务失败');
  }
}

export function enqueueFavoriteCloudflareUploads(rows: readonly CloudflareUploadCandidate[]): {
  queued: number;
  active: number;
} {
  const tasks: TaskBatchItemInput[] = [];
  let active = 0;
  for (const row of rows) {
    if (row.cloudflareImageUrl?.trim()) continue;
    const scope = `file:${row.id}`;
    if (hasActiveTask(CLOUDFLARE_UPLOAD_TASK_TYPES, scope)) {
      active += 1;
      continue;
    }
    tasks.push(uploadTaskInput(row));
  }
  if (!tasks.length) return { queued: 0, active };
  createTaskBatch({
    scope: 'favorite-cloudflare-upload',
    tasks,
  });
  return { queued: tasks.length, active };
}

export async function uploadFavoriteImageToCloudflare(
  row: CachedPicRow,
  onStep?: (message: string) => void,
): Promise<string> {
  if (!isCloudflareImageUploadConfigured()) {
    throw new Error('Cloudflare Image 未配置');
  }
  onStep?.('下载图片到本地');
  const localized = await ensureExternalFileLocal(row);
  if (!localized.localPath) throw new Error('没有可用的本地图片');
  const file = await readLocalImageBytes(localized.localPath);
  if (!file) throw new Error('读取本地图片失败');
  const extension = path.extname(localized.localPath).toLowerCase() || '.jpg';
  onStep?.('上传到 Cloudflare Image');
  const cloudflareUrl = await uploadCloudflareImage({
    bytes: file.bytes,
    contentType: localized.mimeType || file.contentType,
    filename: `velo-${row.id}-${row.position + 1}${extension}`,
  });
  if (!cloudflareUrl) throw new Error('Cloudflare Image 未配置');
  updateGalleryImageCloudflareUrl(row.id, cloudflareUrl);
  return cloudflareUrl;
}
