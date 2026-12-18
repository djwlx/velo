import { request } from '@/utils/request';

export type AiStatus = {
  configured: boolean;
  baseUrl: string;
  model: string;
  connected: boolean;
  latencyMs: number;
  error?: string;
};

export type AiConnectionResult = {
  connected: boolean;
  latencyMs: number;
  error?: string;
};

export type AiModelsResult = {
  connected: boolean;
  models: string[];
  error?: string;
};

export const getAiStatus = (options: { signal?: AbortSignal } = {}) =>
  request<AiStatus>('/ai/status', {
    toast: false,
    signal: options.signal,
  });

export const testAiConnection = (payload: {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}) =>
  request<AiConnectionResult>('/ai/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

export const getAiModels = (payload: { baseUrl?: string; apiKey?: string }) =>
  request<AiModelsResult>('/ai/models', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
