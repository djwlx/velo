import { Hono } from 'hono';

import { accountRoute } from './routes/account.js';
import { cacheRoute } from './routes/cache.js';
import { filesRoute } from './routes/files.js';
import { randomRoute } from './routes/random.js';
import { statsRoute } from './routes/stats.js';
import type { Pan115Env } from './types.js';

export const pan115Route = new Hono<Pan115Env>();

pan115Route.route('/account', accountRoute);
pan115Route.route('/stats', statsRoute);
pan115Route.route('/random', randomRoute);
pan115Route.route('/files', filesRoute);
pan115Route.route('/cache', cacheRoute);
