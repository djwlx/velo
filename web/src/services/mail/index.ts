import { request } from '@/utils/request';

export type MailStatus = {
  configured: boolean;
  host: string;
  connected: boolean;
  latencyMs: number;
  error?: string;
};

export const getMailStatus = (
  options: { signal?: AbortSignal } = {}
) =>
  request<MailStatus>('/mail/status', {
    toast: false,
    signal: options.signal,
  });
