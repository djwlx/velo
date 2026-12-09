import { Hono } from 'hono';

import { injectCookie } from '../middleware/cookie.js';
import { getRandomPic } from '../services/pic.js';
import { getRandomVideo } from '../services/video.js';
import type { Pan115Env } from '../types.js';

export const randomRoute = new Hono<Pan115Env>();

randomRoute.use('*', injectCookie);
randomRoute.get('/pic', getRandomPic);
randomRoute.get('/video', getRandomVideo);
