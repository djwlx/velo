import { Hono } from 'hono';

import { requirePermission } from '../../../middleware/auth.js';
import { injectCookie } from '../middleware/cookie.js';
import { deleteFiles, getFile, getFiles } from '../services/files.js';
import { getVideoStream } from '../services/video.js';
import type { Pan115Env } from '../types.js';

export const filesRoute = new Hono<Pan115Env>();

filesRoute.use('*', injectCookie);
filesRoute.delete('/', requirePermission('file:write'), deleteFiles);
filesRoute.get('/:cid', requirePermission('admin'), getFiles);
filesRoute.get('/:pickCode/download', requirePermission('admin'), getFile);
filesRoute.get('/:pickCode/stream', requirePermission('admin'), getVideoStream);
