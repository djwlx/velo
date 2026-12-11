import { ACCESS_TOKEN_KEY, API_BASE_URL, request } from '@/utils/request';
import type { GetPan115FilesParams, Pan115FileList } from './types';

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

const isPositiveInteger = (value: number): boolean =>
  Number.isSafeInteger(value) && value >= 1;

const validateParams = ({
  cid,
  page,
  pageSize,
}: Required<GetPan115FilesParams>) => {
  if (!/^\d+$/.test(cid)) {
    throw new TypeError('cid must contain only digits');
  }
  if (!isPositiveInteger(page)) {
    throw new RangeError('page must be a positive integer');
  }
  if (!isPositiveInteger(pageSize) || pageSize > MAX_PAGE_SIZE) {
    throw new RangeError(`pageSize must be between 1 and ${MAX_PAGE_SIZE}`);
  }
};

export const getFileList = ({
  cid,
  page = DEFAULT_PAGE,
  pageSize = DEFAULT_PAGE_SIZE,
}: GetPan115FilesParams) => {
  const params = { cid: cid.trim(), page, pageSize };
  validateParams(params);

  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });

  return request<Pan115FileList>(
    `/115/files/${encodeURIComponent(params.cid)}?${query.toString()}`
  );
};

export const getFileDownloadUrl = (pickCode: string): string => {
  const normalizedPickCode = pickCode.trim();
  if (!normalizedPickCode) {
    throw new TypeError('pickCode is required');
  }

  return `${API_BASE_URL}/115/files/${encodeURIComponent(normalizedPickCode)}/download`;
};

export type RandomPicInfo = {
  pickCode: string;
  /** 115 文件 ID，用于删除 */
  fileId: string;
  /** 图片所在 115 文件夹 ID（本地缓存库中的 pid） */
  pid: string | null;
  name: string;
  mime: string;
  sizeBytes: number | string;
  /** 115 CDN 原始地址 */
  url: string;
};

export const getRandomPic = async (): Promise<RandomPicInfo> => {
  const params = new URLSearchParams({ mode: 'json', t: String(Date.now()) });
  const response = await request<RandomPicInfo>(
    `/115/random/pic?${params.toString()}`
  );
  return response.data;
};

export type RandomVideoInfo = {
  pickCode: string;
  /** 115 文件 ID，用于删除 */
  fileId: string;
  /** 视频所在 115 文件夹 ID（本地缓存库中的 pid） */
  pid: string | null;
  name: string;
  mime: string;
  sizeBytes: number | string;
  url: string;
};

const MAX_RANDOM_EXCLUDE_CODES = 500;

export const getRandomVideo = async (
  excludeCodes: string[] = []
): Promise<RandomVideoInfo> => {
  const params = new URLSearchParams({ mode: 'json' });
  for (const code of excludeCodes.slice(-MAX_RANDOM_EXCLUDE_CODES)) {
    params.append('exclude', code);
  }
  const response = await request<RandomVideoInfo>(
    `/115/random/video?${params.toString()}`
  );
  return response.data;
};

export const getRandomVideoStreamUrl = (pickCode: string): string => {
  const normalizedPickCode = pickCode.trim();
  if (!normalizedPickCode) {
    throw new TypeError('pickCode is required');
  }

  return `${API_BASE_URL}/115/random/video?pickCode=${encodeURIComponent(normalizedPickCode)}`;
};

export const getVideoStreamUrl = (pickCode: string): string => {
  const normalizedPickCode = pickCode.trim();
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(normalizedPickCode)) {
    throw new TypeError('Invalid pickCode');
  }

  const url = new URL(
    `${API_BASE_URL}/115/files/${encodeURIComponent(normalizedPickCode)}/stream`,
    window.location.origin
  );
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (token) url.searchParams.set('token', token);
  return url.toString();
};

export type Delete115FilesPayload = {
  /** 要删除的 115 文件 / 文件夹 ID */
  ids: string[];
  /** 文件对应的 pickCode，用于同步清理本地缓存 */
  pickCodes?: string[];
  /** 文件夹对应的 cid，用于同步清理本地缓存 */
  cids?: string[];
};

export const delete115Files = (payload: Delete115FilesPayload) =>
  request<{ deleted: number }>('/115/files', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

export const get115AccountStatus = () =>
  request<{
    bound: boolean;
    profile: { userName: string; avatarUrl: string | null } | null;
    profileAvailable: boolean;
  }>('/115/account');

export interface Pan115CacheStats {
  cachedRandomPicCount: number;
  cachedRandomVideoCount: number;
}

export const get115CacheStats = () =>
  request<Pan115CacheStats>('/115/stats');

export const start115QrLogin = () =>
  request<{ sessionId: string; imageDataUrl: string; expiresAt: number }>(
    '/115/account/qr',
    { method: 'POST' }
  );

export const poll115QrLogin = (sessionId: string) =>
  request<{
    status: 'waiting' | 'scanned' | 'authorized' | 'expired' | 'failed';
  }>(`/115/account/qr/${encodeURIComponent(sessionId)}`);

export const remove115Account = () =>
  request<{ bound: false }>('/115/account', { method: 'DELETE' });

const normalizeCacheCids = (cids: string[]): string[] => {
  if (!Array.isArray(cids)) {
    throw new TypeError('cids must be an array');
  }
  if (cids.some((cid) => typeof cid !== 'string')) {
    throw new TypeError('cids must contain only strings');
  }

  const normalizedCids = [...new Set(cids.map((cid) => cid.trim()))];
  if (
    normalizedCids.length === 0 ||
    normalizedCids.length > 100 ||
    normalizedCids.some((cid) => !/^\d{1,64}$/.test(cid))
  ) {
    throw new TypeError('cids must contain 1 to 100 numeric ids');
  }

  return normalizedCids;
};

const postCacheRequest = (path: string, cids: string[]) =>
  request<{ cids: string[]; started: boolean }>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cid: normalizeCacheCids(cids) }),
  });

export const cachePics = (cids: string[]) =>
  postCacheRequest('/115/cache/pic', cids);

export const cacheVideos = (cids: string[]) =>
  postCacheRequest('/115/cache/video', cids);

export const clearPics = () =>
  request<{ cleared: true }>('/115/cache/pic', { method: 'DELETE' });

export const clearVideos = () =>
  request<{ cleared: true }>('/115/cache/video', { method: 'DELETE' });

export type {
  GetPan115FilesParams,
  Pan115FileItem,
  Pan115FileList,
  Pan115PathItem,
} from './types';
