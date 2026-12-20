import { Hono } from 'hono';

import { requirePermission } from '../../../middleware/auth.js';
import {
  cleanupPicCacheHandler,
  getAutoUpdateStatusHandler,
  getGalleryFileImageHandler,
  getProviderCacheStatsHandler,
  getTagStatusHandler,
  listProviderOptionsHandler,
  listProvidersHandler,
  randomPicHandler,
  runAutoUpdateHandler,
  searchCachedPicsHandler,
  startPicTaggingHandler,
  startProviderCacheHandler,
  updateAutoUpdateConfigHandler,
} from '../services/pic-handlers.js';

export const picRoute = new Hono();

picRoute.get('/providers', listProvidersHandler);
picRoute.get('/providers/list', listProviderOptionsHandler);
picRoute.get('/cache/stats', getProviderCacheStatsHandler);
picRoute.get('/auto-update', getAutoUpdateStatusHandler);
picRoute.put('/auto-update', updateAutoUpdateConfigHandler);
picRoute.post('/auto-update/run', runAutoUpdateHandler);
picRoute.post('/cache/cleanup', cleanupPicCacheHandler);
picRoute.post('/cache', startProviderCacheHandler);
picRoute.get('/tag/status', requirePermission('admin'), getTagStatusHandler);
picRoute.post('/tag', requirePermission('admin'), startPicTaggingHandler);
picRoute.get('/search', searchCachedPicsHandler);
picRoute.get('/file/:id/image', requirePermission('admin'), getGalleryFileImageHandler);
picRoute.get('/random', randomPicHandler);
