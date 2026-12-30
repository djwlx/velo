import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import { getMailStatusHandler } from './services/status.js';

export const mailRoute = new Hono();

mailRoute.use('*', requirePermission('admin'));
mailRoute.get('/status', getMailStatusHandler);
