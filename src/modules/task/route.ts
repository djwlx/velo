import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import {
  deleteTasksHandler,
  getTaskHandler,
  getTaskStatsHandler,
  listTasksHandler,
} from './service.js';

export const taskRoute = new Hono();

taskRoute.use('*', requirePermission('admin'));
taskRoute.get('/', listTasksHandler);
taskRoute.get('/stats', getTaskStatsHandler);
taskRoute.get('/:id', getTaskHandler);
taskRoute.delete('/', deleteTasksHandler);
