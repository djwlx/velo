import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import { createTaskBatch, hasActiveTask, summarizeTaskBatch } from '../../task/service.js';
import { isTerminalTaskStatus, TASK_TYPE } from '../../task/types.js';
import type { PicDownloadFolderExtra, TaskDto } from '../../task/types.js';
import { findPicProvider } from '../providers/index.js';
import {
  listExternalFileRowsBySeries,
  updateExternalFileLocalState,
} from '../repositories/external-files.js';
import { ensureExternalFileLocal } from './external-file.js';
import { localFileExists } from './local-files.js';

export type LocalDownloadFolderInput = {
  provider?: string;
  seriesId?: string;
};

export type LocalDownloadJob = {
  state: 'running' | 'done' | 'failed';
  totalFolders: number;
  processedFolders: number;
  totalFiles: number;
  processedFiles: number;
  downloadedFiles: number;
  skippedFiles: number;
  failedFiles: number;
  currentFolder: string | null;
  currentFile: string | null;
  startedAt: number;
  finishedAt?: number;
  error?: string;
};

export type StartLocalDownloadResult =
  | { ok: true; job: LocalDownloadJob }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code: ErrorCode;
      message: MessageKey;
    };

type DownloadFolderResult = {
  totalFiles: number;
  processedFiles: number;
  downloadedFiles: number;
  skippedFiles: number;
  failedFiles: number;
};

type DownloadFolderProgress = {
  current: number;
  total: number;
  message: string;
};

type DownloadFolderDescriptor = {
  provider: string;
  seriesId: string;
  title: string;
  totalFiles: number;
};

const DOWNLOAD_TASK_TYPES = [TASK_TYPE.picDownloadFolder] as const;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapDownloadJob(tasks: TaskDto[]): LocalDownloadJob {
  const running = tasks.find((task) => task.status === 'running');
  const summary = summarizeTaskBatch(tasks);
  let totalFiles = 0;
  let processedFiles = 0;
  let downloadedFiles = 0;
  let skippedFiles = 0;
  let failedFiles = 0;
  for (const task of tasks) {
    const extra = task.extra as Partial<PicDownloadFolderExtra>;
    const total = typeof extra.totalFiles === 'number' ? extra.totalFiles : 0;
    totalFiles += Math.max(task.progress.total, total);
    processedFiles += task.progress.current;
    if (typeof task.result?.downloadedFiles === 'number') {
      downloadedFiles += task.result.downloadedFiles;
    }
    if (typeof task.result?.skippedFiles === 'number') {
      skippedFiles += task.result.skippedFiles;
    }
    if (typeof task.result?.failedFiles === 'number') {
      failedFiles += task.result.failedFiles;
    }
  }
  const runningTitle = running?.extra.title;

  return {
    state: summary.state,
    totalFolders: tasks.length,
    processedFolders: tasks.filter((task) => isTerminalTaskStatus(task.status)).length,
    totalFiles,
    processedFiles,
    downloadedFiles,
    skippedFiles,
    failedFiles,
    currentFolder: running
      ? typeof runningTitle === 'string'
        ? runningTitle
        : running.title
      : null,
    currentFile: running?.progress.message || null,
    startedAt: summary.startedAt,
    ...(summary.finishedAt !== null ? { finishedAt: summary.finishedAt } : {}),
    ...(summary.error ? { error: summary.error } : {}),
  };
}

export function collectDownloadFolders(
  folders: Array<{ provider: string; seriesId: string }>,
): DownloadFolderDescriptor[] {
  const descriptors: DownloadFolderDescriptor[] = [];
  for (const folder of folders) {
    const provider = findPicProvider(folder.provider);
    if (!provider) continue;
    const rows = listExternalFileRowsBySeries(provider.key, folder.seriesId);
    if (!rows.length) continue;
    const title = rows.find((row) => row.title.trim())?.title.trim() || folder.seriesId;
    descriptors.push({
      provider: provider.key,
      seriesId: folder.seriesId,
      title,
      totalFiles: rows.length,
    });
  }
  return descriptors;
}

export async function downloadSeriesFolder(
  input: { provider: string; seriesId: string },
  onProgress?: (progress: DownloadFolderProgress) => void,
): Promise<DownloadFolderResult> {
  const provider = findPicProvider(input.provider);
  if (!provider) throw new Error('图源不存在');
  const rows = listExternalFileRowsBySeries(provider.key, input.seriesId);
  if (!rows.length) throw new Error('图库文件夹不存在或已被删除');

  const folderTitle = rows.find((row) => row.title.trim())?.title.trim() || input.seriesId;
  let downloadedFiles = 0;
  let skippedFiles = 0;
  let failedFiles = 0;
  let processedFiles = 0;

  onProgress?.({
    current: 0,
    total: rows.length,
    message: `${folderTitle} 准备中`,
  });

  for (const row of rows) {
    if (row.downloadStatus === 'done' && row.localPath && localFileExists(row.localPath)) {
      skippedFiles += 1;
      processedFiles += 1;
      onProgress?.({
        current: processedFiles,
        total: rows.length,
        message: `${folderTitle} #${row.position + 1}`,
      });
      continue;
    }

    updateExternalFileLocalState(row.id, {
      downloadStatus: 'downloading',
      downloadError: '',
    });
    try {
      await ensureExternalFileLocal(row);
      downloadedFiles += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      updateExternalFileLocalState(row.id, {
        downloadStatus: 'failed',
        downloadError: message.slice(0, 500),
      });
      failedFiles += 1;
    }
    processedFiles += 1;
    onProgress?.({
      current: processedFiles,
      total: rows.length,
      message: `${folderTitle} #${row.position + 1}`,
    });
    await sleep(60);
  }

  return {
    totalFiles: rows.length,
    processedFiles,
    downloadedFiles,
    skippedFiles,
    failedFiles,
  };
}

export function startLocalDownload(input: {
  folders?: LocalDownloadFolderInput[];
}): StartLocalDownloadResult {
  const rawFolders = input.folders;
  if (!Array.isArray(rawFolders) || !rawFolders.length) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }

  const unique = new Map<string, { provider: string; seriesId: string }>();
  for (const item of rawFolders) {
    if (!item || typeof item !== 'object') {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'invalidRequest',
      };
    }
    const provider = findPicProvider(typeof item.provider === 'string' ? item.provider : '');
    if (!provider) {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'invalidProvider',
      };
    }
    const seriesId = typeof item.seriesId === 'string' ? item.seriesId.trim() : '';
    if (!seriesId || seriesId.length > 500) {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'invalidRequest',
      };
    }
    unique.set(`${provider.key}\u0000${seriesId}`, { provider: provider.key, seriesId });
  }
  if (unique.size > 200) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  if (hasActiveTask(DOWNLOAD_TASK_TYPES)) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'localDownloadRunning',
    };
  }

  const folders = collectDownloadFolders([...unique.values()]);
  if (!folders.length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'galleryFolderNotFound',
    };
  }

  const batch = createTaskBatch({
    scope: 'global',
    tasks: folders.map((folder) => ({
      type: TASK_TYPE.picDownloadFolder,
      title: `下载到本地：${folder.title}`,
      extra: {
        provider: folder.provider,
        seriesId: folder.seriesId,
        title: folder.title,
        totalFiles: folder.totalFiles,
      },
    })),
  });

  rootLogger.info(
    { batchId: batch.batchId, folderCount: folders.length },
    'local download tasks created',
  );
  return { ok: true, job: mapDownloadJob(batch.tasks) };
}
