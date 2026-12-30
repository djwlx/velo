import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import type { MessageKey } from '../../../i18n/index.js';
import { fail, success } from '../../../utils/response.js';
import { createTaskBatch, hasActiveTask } from '../../task/service.js';
import { TASK_TYPE } from '../../task/types.js';
import { clearFilesByClass } from '../repositories/files.js';
import type { Pan115Env } from '../types.js';
import { getPan115FileClassLabel } from '../utils/index.js';
import { parseCacheDirectoriesRequest } from './cache-ids.js';

const PAN115_CACHE_TASK_TYPES = [TASK_TYPE.pan115Cache] as const;

export function createCacheHandler(
  fileClass: string,
  runningMessage: MessageKey,
): Handler<Pan115Env> {
  return async (c) => {
    if (hasActiveTask(PAN115_CACHE_TASK_TYPES, fileClass)) {
      return c.json(fail(runningMessage, ErrorCode.ResourceConflict), 409);
    }

    const parsed = parseCacheDirectoriesRequest(await c.req.json<unknown>());
    if (!parsed) {
      return c.json(fail('invalidRequest', ErrorCode.InvalidRequest), 400);
    }
    const label = getPan115FileClassLabel(fileClass);

    createTaskBatch({
      scope: fileClass,
      tasks: parsed.directories.map((directory) => {
        const name = directory.name || `目录 ${directory.cid}`;
        return {
          type: TASK_TYPE.pan115Cache,
          title: `缓存 115 ${label}：${name}`,
          extra: {
            fileClass,
            cid: directory.cid,
            name,
            delayMs: parsed.delayMs,
          },
        };
      }),
    });

    return c.json(
      success({
        cids: parsed.directories.map((directory) => directory.cid),
        started: true,
      }),
    );
  };
}

export function createClearHandler(
  fileClass: string,
  runningMessage: MessageKey,
): Handler<Pan115Env> {
  return (c) => {
    if (hasActiveTask(PAN115_CACHE_TASK_TYPES, fileClass)) {
      return c.json(fail(runningMessage, ErrorCode.ResourceConflict), 409);
    }
    clearFilesByClass(fileClass);
    return c.json(success({ cleared: true }));
  };
}
