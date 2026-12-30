import type { Handler } from 'hono';

import { success } from '../../../utils/response.js';
import { getMailConfig } from './config.js';
import { createMailTransport } from './sender.js';

export type MailStatus = {
  configured: boolean;
  host: string;
  connected: boolean;
  latencyMs: number;
  error?: string;
};

export async function getMailStatus(): Promise<MailStatus> {
  const config = getMailConfig();
  if (!config) {
    return { configured: false, host: '', connected: false, latencyMs: 0 };
  }
  const startedAt = Date.now();
  const transporter = createMailTransport(config);
  try {
    await transporter.verify();
    return {
      configured: true,
      host: config.host,
      connected: true,
      latencyMs: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      configured: true,
      host: config.host,
      connected: false,
      latencyMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : '连接失败',
    };
  } finally {
    transporter.close();
  }
}

export const getMailStatusHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(await getMailStatus()));
};
