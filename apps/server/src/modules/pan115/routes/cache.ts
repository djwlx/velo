import { Hono } from 'hono';

import { requirePermission } from '../../../middleware/auth.js';
import { injectCookie } from '../middleware/cookie.js';
import { cacheFileIdInDB, clearPicsHandler } from '../services/pic.js';
import { cacheVideoFileIdInDB, clearVideosHandler } from '../services/video.js';
import type { Pan115Env } from '../types.js';

export const cacheRoute = new Hono<Pan115Env>();

cacheRoute.use('*', injectCookie);
cacheRoute.use('*', requirePermission('admin'));
cacheRoute.post('/pic', cacheFileIdInDB);
cacheRoute.delete('/pic', clearPicsHandler);
cacheRoute.post('/video', cacheVideoFileIdInDB);
cacheRoute.delete('/video', clearVideosHandler);
