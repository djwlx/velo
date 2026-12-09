import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import { success } from '../../utils/response.js';
import { getFileCount } from '../pan115/repositories/files.js';

export const dashboardRoute = new Hono();

dashboardRoute.use('*', requirePermission('admin'));

dashboardRoute.get('/', (c) =>
  c.json(
    success({
      cachedRandomPicCount: getFileCount('PIC'),
      cachedRandomVideoCount: getFileCount('AVI'),
    }),
  ),
);
