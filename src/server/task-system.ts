import { registerPicCacheTaskHandlers } from '../modules/integration/services/cache-tasks.js';
import { registerPicCloudflareUploadTaskHandlers } from '../modules/integration/services/cloudflare-upload-tasks.js';
import { registerPicDownloadTaskHandlers } from '../modules/integration/services/download-tasks.js';
import { registerPicTagTaskHandlers } from '../modules/integration/services/tagging-tasks.js';
import { registerMangaTaskHandlers } from '../modules/manga/services/library-tasks.js';
import { registerPan115CacheTaskHandlers } from '../modules/pan115/services/cache-tasks.js';
import { taskExecutor } from '../modules/task/executor.js';

let initialized = false;

export function initializeTaskSystem(): void {
  if (initialized) return;
  initialized = true;
  registerPicCacheTaskHandlers();
  registerPicTagTaskHandlers();
  registerPicDownloadTaskHandlers();
  registerPicCloudflareUploadTaskHandlers();
  registerMangaTaskHandlers();
  registerPan115CacheTaskHandlers();
  taskExecutor.start();
}
