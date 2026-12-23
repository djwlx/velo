import { ACCESS_TOKEN_KEY, API_BASE_URL, request } from '@/utils/request';

import type {
  ExternalGalleryAlbumsPage,
  ExternalGalleryCloudflareUploadResult,
  ExternalGalleryFavoriteResult,
  ExternalGalleryFavoritesPage,
  ExternalGalleryFolderDetail,
  ExternalGalleryImagesPage,
  ExternalGalleryTrashResult,
} from './types';

export const getExternalGalleryImages = (
  options: {
    page?: number;
    pageSize?: number;
    provider?: string;
    seed?: number;
    signal?: AbortSignal;
  } = {}
) => {
  const params = new URLSearchParams();
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));
  if (options.provider) params.set('provider', options.provider);
  if (options.seed) params.set('seed', String(options.seed));
  const query = params.toString();
  return request<ExternalGalleryImagesPage>(
    `/integration/gallery/images${query ? `?${query}` : ''}`,
    { toast: false, signal: options.signal }
  );
};

export const getExternalGalleryFavorites = (
  options: {
    page?: number;
    pageSize?: number;
    signal?: AbortSignal;
  } = {}
) => {
  const params = new URLSearchParams();
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));
  const query = params.toString();
  return request<ExternalGalleryFavoritesPage>(
    `/integration/gallery/favorites${query ? `?${query}` : ''}`,
    { toast: false, signal: options.signal }
  );
};

export const setExternalGalleryFavorite = (fileId: number, favorite: boolean) =>
  request<ExternalGalleryFavoriteResult>('/integration/gallery/favorite', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileId, favorite }),
  });

export const uploadMissingFavoriteImagesToCloudflare = () =>
  request<ExternalGalleryCloudflareUploadResult>(
    '/integration/gallery/favorites/cloudflare-upload',
    { method: 'POST' }
  );

export const getExternalGalleryAlbums = (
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
  return request<ExternalGalleryAlbumsPage>(
    `/integration/gallery/albums${query ? `?${query}` : ''}`,
    { toast: false, signal: options.signal }
  );
};

export const getExternalGalleryFolder = (
  provider: string,
  seriesId: string,
  options: {
    page?: number;
    pageSize?: number;
    signal?: AbortSignal;
  } = {}
) => {
  const params = new URLSearchParams({ provider, seriesId });
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));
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
  request<unknown>('/integration/gallery/download', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folders }),
  });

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
  request<unknown>('/integration/gallery/tag', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folders }),
  });
