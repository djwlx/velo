import { request } from '@/utils/request';

import type {
  PicCacheCleanupMode,
  PicCacheCleanupResult,
  PicCacheJob,
  PicCachePreset,
  PicProviderCacheStats,
  PicProviderStatus,
  PicProviderSummary,
} from './types';

export const getPicProviderList = () =>
  request<PicProviderSummary[]>('/integration/pic/providers/list');

export const getPicProviderStatus = (
  provider: string,
  options: { signal?: AbortSignal } = {}
) =>
  request<PicProviderStatus[]>(
    `/integration/pic/providers?provider=${encodeURIComponent(provider)}`,
    { toast: false, signal: options.signal }
  );

export const getPicCacheStats = (options: { signal?: AbortSignal } = {}) =>
  request<PicProviderCacheStats[]>('/integration/pic/cache/stats', {
    toast: false,
    signal: options.signal,
  });

export const startPicProviderCache = (payload: {
  provider: string;
  preset: PicCachePreset;
  startDate?: string;
  endDate?: string;
}) =>
  request<PicCacheJob>('/integration/pic/cache', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

export const cleanupPicCache = (payload: {
  mode: PicCacheCleanupMode;
  days?: number;
  provider?: string;
}) =>
  request<PicCacheCleanupResult>('/integration/pic/cache/cleanup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
