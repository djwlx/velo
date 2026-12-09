import { serve } from '@hono/node-server';
import { ErrorCode } from '@velo/shared';
import { Hono } from 'hono';
import type { ErrorHandler } from 'hono';
import { cors } from 'hono/cors';
import { requestId } from 'hono/request-id';

import { rootLogger } from './libs/logger.js';
import { loggerMiddleware } from './middleware/logger.js';
import { webMiddleware } from './middleware/web.js';
import { api } from './routes/index.js';
import { fail } from './utils/response.js';

const errorHandler: ErrorHandler = (error, c) => {
  rootLogger.error({ err: error, requestId: c.var.requestId }, 'unhandled request error');
  return c.json(fail('internalError', ErrorCode.InternalError), 500);
};

const app = new Hono();

app.onError(errorHandler);

app.use('*', cors({ origin: '*' }));
app.use(requestId());

app.use(loggerMiddleware());

app.route('/api', api);

app.use('*', webMiddleware());

serve(
  {
    fetch: app.fetch,
    port: 3000,
  },
  (info) => {
    console.log(`Server is running on port:${info.port}`);
  },
);
