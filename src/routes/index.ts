import { Hono } from 'hono';

import { authMiddleware } from '../middleware/auth.js';
import { aiRoute } from '../modules/ai/route.js';
import { astrbotRoute } from '../modules/astrbot/route.js';
import { authRoute } from '../modules/auth/route.js';
import { cloudflareImageRoute } from '../modules/cloudflare-image/route.js';
import { configRoute } from '../modules/config/route.js';
import { filesRoute } from '../modules/files/route.js';
import { integrationRoute } from '../modules/integration/route.js';
import { pan115Route } from '../modules/pan115/route.js';
import { logsRoute } from '../modules/system-logs/route.js';
import { taskRoute } from '../modules/task/route.js';

export const api = new Hono();
api.use('*', authMiddleware);
api.route('/ai', aiRoute);
api.route('/astrbot', astrbotRoute);
api.route('/auth', authRoute);
api.route('/cloudflare-image', cloudflareImageRoute);
api.route('/115', pan115Route);
api.route('/config', configRoute);
api.route('/files', filesRoute);
api.route('/integration', integrationRoute);
api.route('/logs', logsRoute);
api.route('/tasks', taskRoute);
