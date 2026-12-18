import { rm, rmdir } from 'node:fs/promises';
import path from 'node:path';

import { ErrorCode } from '@velo/shared';

import type { MessageKey } from '../../../i18n/index.js';
import { rootLogger } from '../../../libs/logger.js';
import { addDays, todayDateString } from '../cache-dates.js';
import { findPicProvider } from '../providers/index.js';
import { clearCacheRanges, trimCacheRanges } from '../repositories/cache-ranges.js';
import { deleteExternalFilesForCleanup } from '../repositories/external-files.js';
import { DOWNLOADS_DIRECTORY, resolveLocalDownloadPath } from './local-files.js';

export type CacheCleanupMode = 'all' | 'keepRecentDays';

export type CacheCleanupResult =
  | {
      ok: true;
      data: {
        mode: CacheCleanupMode;
        deletedCount: number;
        deletedFiles: number;
        cutoffDate?: string;
        provider?: string;
      };
    }
  | {
      ok: false;
      status: 400;
      code: ErrorCode;
      message: MessageKey;
    };

async function pruneEmptyParents(directory: string): Promise<void> {
  let current = path.resolve(directory);
  const root = path.resolve(DOWNLOADS_DIRECTORY);
  while (current.startsWith(`${root}${path.sep}`)) {
    try {
      await rmdir(current);
    } catch {
      break;
    }
    current = path.dirname(current);
  }
}

async function removeLocalFiles(localPaths: string[]): Promise<number> {
  let deleted = 0;
  for (const localPath of new Set(localPaths)) {
    const absolute = resolveLocalDownloadPath(localPath);
    if (!absolute) continue;
    try {
      await rm(absolute, { force: true });
      deleted += 1;
      await pruneEmptyParents(path.dirname(absolute));
    } catch {
      // 单个本地文件删除失败不影响数据库清理结果。
    }
  }
  return deleted;
}

export async function cleanupPicCache(input: {
  mode?: string;
  days?: number;
  provider?: string;
}): Promise<CacheCleanupResult> {
  const providerInput = input.provider?.trim();
  let providerKey: string | undefined;
  if (providerInput && providerInput !== 'all') {
    const provider = findPicProvider(providerInput);
    if (!provider) {
      return {
        ok: false,
        status: 400,
        code: ErrorCode.ValidationFailed,
        message: 'invalidProvider',
      };
    }
    providerKey = provider.key;
  }
  const mode = input.mode?.trim();
  if (mode !== 'all' && mode !== 'keepRecentDays') {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }

  if (mode === 'all') {
    const result = deleteExternalFilesForCleanup({ mode: 'all' }, providerKey);
    const deletedFiles = await removeLocalFiles(result.localPaths);
    clearCacheRanges(providerKey);
    rootLogger.info(
      { provider: providerKey, deletedCount: result.deletedCount, deletedFiles },
      'pic cache cleanup all done',
    );
    return {
      ok: true,
      data: {
        mode,
        deletedCount: result.deletedCount,
        deletedFiles,
        ...(providerKey ? { provider: providerKey } : {}),
      },
    };
  }

  const days = input.days;
  if (!Number.isSafeInteger(days) || (days as number) < 1 || (days as number) > 3650) {
    return {
      ok: false,
      status: 400,
      code: ErrorCode.ValidationFailed,
      message: 'invalidRequest',
    };
  }
  const cutoffDate = addDays(todayDateString(), -((days as number) - 1));
  const result = deleteExternalFilesForCleanup(
    {
      mode: 'keepRecentDays',
      cutoffDate,
    },
    providerKey,
  );
  const deletedFiles = await removeLocalFiles(result.localPaths);
  trimCacheRanges(cutoffDate, providerKey);
  rootLogger.info(
    {
      provider: providerKey,
      days,
      cutoffDate,
      deletedCount: result.deletedCount,
      deletedFiles,
    },
    'pic cache cleanup recent days done',
  );
  return {
    ok: true,
    data: {
      mode,
      deletedCount: result.deletedCount,
      deletedFiles,
      cutoffDate,
      ...(providerKey ? { provider: providerKey } : {}),
    },
  };
}
