import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import {
  deleteAccountHandler,
  getAccountsHandler,
  saveAccountHandler,
} from './service.js';

export const accountsRoute = new Hono();

accountsRoute.use('*', requirePermission('admin'));
accountsRoute.get('/', getAccountsHandler);
accountsRoute.put('/:provider', saveAccountHandler);
accountsRoute.delete('/:provider', deleteAccountHandler);
