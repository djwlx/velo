import { Hono } from 'hono';

import { authMiddleware } from '../middleware/auth.js';
import { authRoute } from '../modules/auth/route.js';
import { configRoute } from '../modules/config/route.js';
import { filesRoute } from '../modules/files/route.js';
import { pan115Route } from '../modules/pan115/route.js';
import { providerRoute } from '../modules/provider/route.js';

export const api = new Hono();
api.use('*', authMiddleware);
api.route('/providers', providerRoute);
api.route('/auth', authRoute);
api.route('/115', pan115Route);
api.route('/config', configRoute);
api.route('/files', filesRoute);
