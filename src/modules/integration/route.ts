import { Hono } from 'hono';

import { galleryRoute } from './routes/gallery.js';
import { picRoute } from './routes/pic.js';

export const integrationRoute = new Hono();

integrationRoute.route('/pic', picRoute);
integrationRoute.route('/gallery', galleryRoute);
