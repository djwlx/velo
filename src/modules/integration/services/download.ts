import { createHash } from 'node:crypto';

import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { isRunning, runExclusive } from '../../../libs/async-lock.js';
import { rootLogger } from '../../../libs/logger.js';
import {
  buildRelativeDownloadPath,
  extensionFromImage,
  localFileExists,
  writeDownloadFile,
} from './local-files.js';
import { findPicProvider } from '../providers/index.js';
import {
  listExternalFileRowsBySeries,
  updateExternalFileLocalState,
} from '../repositories/external-files.js';
import type { CachedPicRow } from '../repositories/external-files.js';
import { fetchProviderImageBySource } from './image.js';
import type { PicProvider } from '../types.js';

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

type PreparedFolder = {
  provider: PicProvider;
  folderTitle: string;
  seriesId: string;
  rows: CachedPicRow[];
};

const DOWNLOAD_LOCK_KEY = 'integration-local-download';
let localDownloadJob: LocalDownloadJob | null = null;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getLocalDownloadJob(): LocalDownloadJob | null {
  return localDownloadJob ? { ...localDownloadJob } : null;
}

async function runDownloadJob(
  folders: PreparedFolder[],
  job: LocalDownloadJob,
): Promise<void> {
  for (const folder of folders) {
    job.currentFolder = `${folder.provider.name} / ${folder.folderTitle}`;
    for (const row of folder.rows) {
      job.currentFile = `${folder.folderTitle} #${row.position + 1}`;
      if (
        row.downloadStatus === 'done' &&
        row.localPath &&
        localFileExists(row.localPath)
      ) {
        job.skippedFiles += 1;
        job.processedFiles += 1;
        continue;
      }
      if (!row.remoteUrl) {
        updateExternalFileLocalState(row.id, {
          downloadStatus: 'failed',
          downloadError: '缺少远程链接',
        });
        job.failedFiles += 1;
        job.processedFiles += 1;
        continue;
      }

      updateExternalFileLocalState(row.id, {
        downloadStatus: 'downloading',
        downloadError: '',
      });
      try {
        const image = await fetchProviderImageBySource(row.source, row.remoteUrl);
        if (!image.contentType.toLowerCase().startsWith('image/')) {
          throw new Error(`invalid content type: ${image.contentType}`);
        }
        const buffer = Buffer.from(await new Response(image.body).arrayBuffer());
        if (!buffer.length) throw new Error('empty file');

        const extension = extensionFromImage(row.remoteUrl, image.contentType);
        const localPath = buildRelativeDownloadPath({
          date: row.publishedAt ?? row.createdAt,
          collectionTitle: folder.folderTitle,
          seriesId: row.seriesId,
          position: row.position,
          extension,
        });
        await writeDownloadFile(localPath, buffer);
        const sha256 = createHash('sha256').update(buffer).digest('hex');
        updateExternalFileLocalState(row.id, {
          downloadStatus: 'done',
          localPath,
          downloadError: '',
          mimeType: image.contentType,
          fileSize: buffer.length,
          sha256,
          downloadedAt: new Date(),
        });
        job.downloadedFiles += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        updateExternalFileLocalState(row.id, {
          downloadStatus: 'failed',
          downloadError: message.slice(0, 500),
        });
        job.failedFiles += 1;
      } finally {
        job.processedFiles += 1;
      }
      await sleep(60);
    }
    job.processedFolders += 1;
  }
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

  const unique = new Map<string, { provider: PicProvider; seriesId: string }>();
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
    unique.set(`${provider.key}\u0000${seriesId}`, { provider, seriesId });
  }
  if (unique.size > 200) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }

  const prepared: PreparedFolder[] = [];
  let totalFiles = 0;
  for (const { provider, seriesId } of unique.values()) {
    const rows = listExternalFileRowsBySeries(provider.key, seriesId);
    if (!rows.length) continue;
    const folderTitle =
      rows.find((row) => row.title.trim())?.title.trim() || seriesId;
    prepared.push({ provider, folderTitle, seriesId, rows });
    totalFiles += rows.length;
  }
  if (!prepared.length) {
    return {
      ok: false,
      status: 404,
      code: ErrorCode.ResourceNotFound,
      message: 'galleryFolderNotFound',
    };
  }
  if (isRunning(DOWNLOAD_LOCK_KEY)) {
    return {
      ok: false,
      status: 409,
      code: ErrorCode.ResourceConflict,
      message: 'localDownloadRunning',
    };
  }

  const job: LocalDownloadJob = {
    state: 'running',
    totalFolders: prepared.length,
    processedFolders: 0,
    totalFiles,
    processedFiles: 0,
    downloadedFiles: 0,
    skippedFiles: 0,
    failedFiles: 0,
    currentFolder: prepared[0]?.folderTitle ?? null,
    currentFile: null,
    startedAt: Date.now(),
  };
  localDownloadJob = job;

  void runExclusive(async () => {
    try {
      await runDownloadJob(prepared, job);
      job.state = 'done';
      job.currentFolder = null;
      job.currentFile = null;
      job.finishedAt = Date.now();
      rootLogger.info(
        {
          totalFolders: job.totalFolders,
          totalFiles: job.totalFiles,
          downloadedFiles: job.downloadedFiles,
          skippedFiles: job.skippedFiles,
          failedFiles: job.failedFiles,
        },
        'local download job done',
      );
    } catch (error) {
      job.state = 'failed';
      job.error = error instanceof Error ? error.message : String(error);
      job.finishedAt = Date.now();
      rootLogger.error({ err: error }, 'local download job failed');
    }
  }, DOWNLOAD_LOCK_KEY);

  return { ok: true, job: { ...job } };
}
