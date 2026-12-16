import type { Context } from 'hono';

import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import type { Pan115Env } from '../types.js';

const DEFAULT_PROXY_115 = false;

export function is115LocalProxyEnabled(): boolean {
  const value = getConfigValue(ConfigKey.proxy115);
  if (value === undefined) return DEFAULT_PROXY_115;
  return value === 'true';
}

export function redirectTo115(c: Context<Pan115Env>, url: string): Response {
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Cache-Control', 'no-store');
  return c.redirect(url, 302);
}
