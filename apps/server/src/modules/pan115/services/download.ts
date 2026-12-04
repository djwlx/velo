import type { Context } from 'hono';

import { get115LocalProxyEnabled } from '../../accounts/repository.js';
import type { Pan115Env } from '../types.js';

export function is115LocalProxyEnabled(): boolean {
  return get115LocalProxyEnabled();
}

export function redirectTo115(c: Context<Pan115Env>, url: string): Response {
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Cache-Control', 'no-store');
  return c.redirect(url, 302);
}
