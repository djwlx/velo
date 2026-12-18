import { ACCESS_TOKEN_KEY, API_BASE_URL, request } from '@/utils/request';

import type {
  ExternalGalleryDateImagesPage,
  ExternalGalleryDatesPage,
  ExternalGalleryFolderDetail,
  ExternalGalleryFoldersPage,
  ExternalGalleryTrashResult,
  ExternalLocalDownloadJob,
  PicTagJob,
} from './types';

export const getExternalGallery = (
  options: {
    page?: number;
    pageSize?: number;
    provider?: string;
    signal?: AbortSignal;
  } = {}
) => {
  const params = new URLSearchParams();
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));
  if (options.provider) params.set('provider', options.provider);
  const query = params.toString();
  return request<ExternalGalleryDatesPage>(
    `/integration/gallery${query ? `?${query}` : ''}`,
    { toast: false, signal: options.signal }
  );
};

export const getExternalGalleryDate = (
  date: string,
  options: {
    page?: number;
    pageSize?: number;
    provider?: string;
    signal?: AbortSignal;
  } = {}
) => {
  const params = new URLSearchParams({ date });
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));
  if (options.provider) params.set('provider', options.provider);
  return request<ExternalGalleryDateImagesPage>(
    `/integration/gallery/date?${params.toString()}`,
    { toast: false, signal: options.signal }
  );
};

export const getExternalGalleryFolders = (
  date: string,
  options: {
    page?: number;
    pageSize?: number;
    provider?: string;
    signal?: AbortSignal;
  } = {}
) => {
  const params = new URLSearchParams({ date });
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));
  if (options.provider) params.set('provider', options.provider);
  return request<ExternalGalleryFoldersPage>(
    `/integration/gallery/folders?${params.toString()}`,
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

export const startExternalGalleryDownload = (
  folders: Array<{ provider: string; seriesId: string }>
) =>
  request<ExternalLocalDownloadJob>('/integration/gallery/download', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folders }),
  });

export const getExternalGalleryDownloadStatus = (
  options: { signal?: AbortSignal } = {}
) =>
  request<ExternalLocalDownloadJob | null>(
    '/integration/gallery/download/status',
    {
      toast: false,
      signal: options.signal,
    }
  );

export const trashExternalGalleryFolders = (
  folders: Array<{ provider: string; seriesId: string }>
) =>
  request<ExternalGalleryTrashResult>('/integration/gallery/trash', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folders }),
  });

export const startExternalGalleryTagging = (
  folders: Array<{ provider: string; seriesId: string }>
) =>
  request<PicTagJob>('/integration/gallery/tag', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folders }),
  });

export const getExternalGalleryTaggingStatus = (
  id: string,
  options: { signal?: AbortSignal } = {}
) =>
  request<PicTagJob | null>(
    `/integration/gallery/tag/status?id=${encodeURIComponent(id)}`,
    { toast: false, signal: options.signal }
  );
