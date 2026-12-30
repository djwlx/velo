import { API_BASE_URL, request } from '@/utils/request';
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

export const get115CacheStats = () => request<Pan115CacheStats>('/115/stats');

export interface CacheDirectoryInput {
  cid: string;
  name: string;
}

const normalizeCacheDirectories = (
  directories: CacheDirectoryInput[]
): CacheDirectoryInput[] => {
  if (!Array.isArray(directories)) {
    throw new TypeError('directories must be an array');
  }
  if (directories.some((directory) => typeof directory?.cid !== 'string')) {
    throw new TypeError('directories must contain cid strings');
  }

  const normalized = new Map<string, string>();
  for (const directory of directories) {
    const cid = directory.cid.trim();
    if (!/^\d{1,64}$/.test(cid)) {
      throw new TypeError('directories must contain numeric ids');
    }
    const name = (directory.name ?? '').trim().slice(0, 255);
    if (!normalized.has(cid) || (!normalized.get(cid) && name)) {
      normalized.set(cid, name);
    }
  }
  if (normalized.size === 0 || normalized.size > 100) {
    throw new TypeError('directories must contain 1 to 100 items');
  }

  return [...normalized.entries()].map(([cid, name]) => ({ cid, name }));
};

const postCacheRequest = (path: string, directories: CacheDirectoryInput[]) =>
  request<{ cids: string[]; started: boolean }>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      directories: normalizeCacheDirectories(directories),
    }),
  });

export const cachePics = (directories: CacheDirectoryInput[]) =>
  postCacheRequest('/115/cache/pic', directories);

export const cacheVideos = (directories: CacheDirectoryInput[]) =>
  postCacheRequest('/115/cache/video', directories);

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
