import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import {
  getCloudflareImageStatusHandler,
  testCloudflareImageHandler,
} from './services/account.js';

export const cloudflareImageRoute = new Hono();

cloudflareImageRoute.use('*', requirePermission('admin'));

cloudflareImageRoute.get('/status', getCloudflareImageStatusHandler);
cloudflareImageRoute.post('/test', testCloudflareImageHandler);
