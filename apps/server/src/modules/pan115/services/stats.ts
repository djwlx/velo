import type { Handler } from 'hono';

import { success } from '../../../utils/response.js';
import { getFileCount } from '../repositories/files.js';
import type { Pan115Env } from '../types.js';

export const getCacheStats: Handler<Pan115Env> = (c) =>
  c.json(
    success({
      cachedRandomPicCount: getFileCount('PIC'),
      cachedRandomVideoCount: getFileCount('AVI'),
    }),
  );
