import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import { getAstrBotStatusHandler, testAstrBotHandler } from './services/account.js';

export const astrbotRoute = new Hono();

astrbotRoute.use('*', requirePermission('admin'));

astrbotRoute.get('/status', getAstrBotStatusHandler);
astrbotRoute.post('/test', testAstrBotHandler);
