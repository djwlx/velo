// src/middleware/logger.ts
import { structuredLogger } from '@hono/structured-logger';
import { getUrlParams } from '@velo/shared';
import type { MiddlewareHandler } from 'hono';

import { rootLogger } from '../libs/logger.js';

const SLOW_REQUEST_THRESHOLD_MS = 1000;
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function loggerMiddleware(): MiddlewareHandler {
  return structuredLogger({
    createLogger: (c) => {
      return rootLogger.child({
        requestId: c.var.requestId,
      });
    },
    onResponse: (logger, c, elapsedMs) => {
      if (!c.req.path.startsWith('/api')) return;

      const status = c.res.status;
      if (status < 400 && READ_METHODS.has(c.req.method) && elapsedMs < SLOW_REQUEST_THRESHOLD_MS) {
        return;
      }

      const fields = {
        method: c.req.method,
        path: c.req.path,
        query: getUrlParams(c.req),
        status,
        elapsedMs,
      };

      if (status >= 500) {
        logger.error(fields, 'request failed');
      } else if (status >= 400) {
        logger.warn(fields, 'request completed with client error');
      } else {
        logger.info(fields, 'request completed');
      }
    },
  });
}
