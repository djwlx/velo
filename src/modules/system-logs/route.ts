import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import { getSystemLogsHandler } from './service.js';

export const logsRoute = new Hono();

logsRoute.get('/', requirePermission('admin'), getSystemLogsHandler);
