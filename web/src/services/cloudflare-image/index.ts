import { request } from '@/utils/request';

export type CloudflareImageStatus = {
  configured: boolean;
  baseUrl: string;
  connected: boolean;
  latencyMs: number;
  error?: string;
};

export type CloudflareImageConnectionResult = {
  connected: boolean;
  latencyMs: number;
  error?: string;
};

export const getCloudflareImageStatus = (
  options: { signal?: AbortSignal } = {}
) =>
  request<CloudflareImageStatus>('/cloudflare-image/status', {
    toast: false,
    signal: options.signal,
  });

export const testCloudflareImageConnection = (payload: {
  baseUrl: string;
  apiToken: string;
}) =>
  request<CloudflareImageConnectionResult>('/cloudflare-image/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
