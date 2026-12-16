import { Hono } from 'hono';

import { requirePermission } from '../../../middleware/auth.js';
import { getCacheStats } from '../services/stats.js';
import type { Pan115Env } from '../types.js';

export const statsRoute = new Hono<Pan115Env>();

statsRoute.use('*', requirePermission('admin'));
statsRoute.get('/', getCacheStats);
