import { Hono } from 'hono';

import { requirePermission } from '../../../middleware/auth.js';
import {
  get115AccountStatus,
  poll115QrLogin,
  remove115Account,
  start115QrLogin,
} from '../services/account.js';
import type { Pan115Env } from '../types.js';

export const accountRoute = new Hono<Pan115Env>();

accountRoute.use('*', requirePermission('admin'));
accountRoute.get('/', get115AccountStatus);
accountRoute.delete('/', remove115Account);
accountRoute.post('/qr', start115QrLogin);
accountRoute.get('/qr/:sessionId', poll115QrLogin);
