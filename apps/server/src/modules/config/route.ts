import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import {
  deleteConfigHandler,
  getConfigHandler,
  getVersionHandler,
  setConfigHandler,
} from './service.js';

export const configRoute = new Hono();

configRoute.get('/version', getVersionHandler);
configRoute.get('/', requirePermission('admin'), getConfigHandler);
configRoute.post('/', requirePermission('admin'), setConfigHandler);
configRoute.delete('/:key', requirePermission('admin'), deleteConfigHandler);
