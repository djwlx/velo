import { request } from '@/utils/request';

import type {
  PicCacheCleanupMode,
  PicCacheCleanupResult,
  PicAutoUpdateRunResult,
  PicAutoUpdateStatus,
  PicCacheJob,
  PicCachePreset,
  PicProviderCacheStats,
  PicProviderStatus,
  PicProviderSummary,
  PicTagJob,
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

export const getPicAutoUpdateStatus = (
  options: { signal?: AbortSignal } = {}
) =>
  request<PicAutoUpdateStatus>('/integration/pic/auto-update', {
    toast: false,
    signal: options.signal,
  });

export const updatePicAutoUpdateConfig = (payload: {
  enabled?: boolean;
  mailNotify?: boolean;
  messageNotify?: boolean;
  providers?: string[];
}) =>
  request<PicAutoUpdateStatus>('/integration/pic/auto-update', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

export const runPicAutoUpdate = () =>
  request<PicAutoUpdateRunResult>('/integration/pic/auto-update/run', {
    method: 'POST',
  });

export const startPicTagging = (payload: {
  provider: string;
  startDate: string;
  endDate: string;
}) =>
  request<PicTagJob>('/integration/pic/tag', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

export const getPicTaggingStatus = (
  provider: string,
  options: { signal?: AbortSignal } = {}
) =>
  request<PicTagJob | null>(
    `/integration/pic/tag/status?provider=${encodeURIComponent(provider)}`,
    { toast: false, signal: options.signal }
  );
