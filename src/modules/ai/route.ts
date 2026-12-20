import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import { getAiModelsHandler, getAiStatusHandler, testAiHandler } from './service.js';

export const aiRoute = new Hono();

aiRoute.use('*', requirePermission('admin'));

aiRoute.get('/status', getAiStatusHandler);
aiRoute.post('/models', getAiModelsHandler);
aiRoute.post('/test', testAiHandler);
