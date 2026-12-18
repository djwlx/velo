import { request } from '@/utils/request';

export type AstrBotStatus = {
  configured: boolean;
  baseUrl: string;
  connected: boolean;
  latencyMs: number;
  error?: string;
};

export type AstrBotConnectionResult =
  | { connected: true; latencyMs: number }
  | { connected: false; latencyMs: number; error: string };

export const getAstrBotStatus = (options: { signal?: AbortSignal } = {}) =>
  request<AstrBotStatus>('/astrbot/status', {
    toast: false,
    signal: options.signal,
  });

export const testAstrBotConnection = (payload: {
  baseUrl: string;
  apiKey: string;
}) =>
  request<AstrBotConnectionResult>('/astrbot/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
