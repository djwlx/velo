import { ACCESS_TOKEN_KEY, API_BASE_URL, request } from '@/utils/request';

export type PicProviderCategory = 1 | 2;

export interface PicProviderSummary {
  provider: string;
  providerName: string;
  category: PicProviderCategory;
  enabled: boolean;
}

export interface PicProviderStatus extends PicProviderSummary {
  available: boolean;
}

export type PicProviderRow = PicProviderSummary & {
  available: boolean | null;
};

export interface PicCacheRange {
  startDate: string;
  endDate: string;
}

export type PicCacheJobState = 'running' | 'done' | 'failed';

export interface PicCacheJob {
  provider: string;
  state: PicCacheJobState;
  startDate: string;
  endDate: string;
  currentDate: string | null;
  processedDays: number;
  totalDays: number;
  cachedItems: number;
  startedAt: number;
  finishedAt?: number;
  error?: string;
}

export type PicCachePreset = 'custom' | 'previousWeek' | 'previousThreeMonths';

export interface PicProviderCacheStats {
  provider: string;
  cachedCount: number;
  localCount: number;
  ranges: PicCacheRange[];
  cachedFrom: string | null;
  cachedTo: string | null;
  job: PicCacheJob | null;
}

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

export interface ExternalGalleryImage {
  id: number;
  provider: string;
  providerName: string;
  category: PicProviderCategory;
  seriesId: string;
  title: string;
  position: number;
  width?: number;
  height?: number;
  publishedAt: string;
  url: string;
}

export interface ExternalGalleryFolder {
  provider: string;
  providerName: string;
  category: PicProviderCategory;
  seriesId: string;
  title: string;
  pageUrl: string;
  date: string;
  imageCount: number;
  coverImageId: number;
}

export interface ExternalGalleryDateGroup {
  date: string;
  imageCount: number;
  seriesCount: number;
  folders: ExternalGalleryFolder[];
  previewImages: ExternalGalleryImage[];
}

export interface ExternalGalleryDatesPage {
  items: ExternalGalleryDateGroup[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExternalGalleryDateImagesPage {
  date: string;
  items: ExternalGalleryImage[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExternalGalleryFolderDetail {
  folder: ExternalGalleryFolder;
  images: ExternalGalleryImage[];
}

export const getExternalGallery = (
  options: { page?: number; pageSize?: number; signal?: AbortSignal } = {}
) => {
  const params = new URLSearchParams();
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));
  const query = params.toString();
  return request<ExternalGalleryDatesPage>(
    `/integration/gallery${query ? `?${query}` : ''}`,
    { toast: false, signal: options.signal }
  );
};

export const getExternalGalleryDate = (
  date: string,
  options: { page?: number; pageSize?: number; signal?: AbortSignal } = {}
) => {
  const params = new URLSearchParams({ date });
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));
  return request<ExternalGalleryDateImagesPage>(
    `/integration/gallery/date?${params.toString()}`,
    { toast: false, signal: options.signal }
  );
};

export const getExternalGalleryFolder = (
  provider: string,
  seriesId: string,
  options: { signal?: AbortSignal } = {}
) => {
  const params = new URLSearchParams({ provider, seriesId });
  return request<ExternalGalleryFolderDetail>(
    `/integration/gallery/folder?${params.toString()}`,
    { toast: false, signal: options.signal }
  );
};

export const getExternalGalleryImageUrl = (fileId: number): string => {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  const query = token ? `?token=${encodeURIComponent(token)}` : '';
  return `${API_BASE_URL}/integration/pic/file/${fileId}/image${query}`;
};
