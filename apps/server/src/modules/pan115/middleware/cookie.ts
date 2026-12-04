import { ErrorCode } from '@velo/shared';
import type { MiddlewareHandler } from 'hono';

import { fail } from '../../../utils/response.js';
import { get115Cookie } from '../../accounts/repository.js';
import type { Pan115Env } from '../types.js';

export const injectCookie: MiddlewareHandler<Pan115Env> = async (c, next) => {
  const cookie = get115Cookie();
  if (!cookie) return c.json(fail('cookie115Missing', ErrorCode.ConfigurationMissing), 503);
  c.set('cookie115', cookie);
  await next();
};
