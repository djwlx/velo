import { getFileDownloadUrl, type Pan115PathItem } from '@/services/pan115';
import { ACCESS_TOKEN_KEY } from '@/utils/request';
import type { BreadcrumbEntry } from './types';

export const PAGE_SIZE = 50;

export const ROOT_ENTRY: BreadcrumbEntry = { cid: '0', name: '115网盘' };

/** 115 文件列表的路由地址，根目录不带 path 参数。 */
export const getFileDirectoryLocation = (directory = ''): string => {
  const query = new URLSearchParams();
  if (directory && directory !== '0' && directory !== '/') {
    query.set('path', directory);
  }
  return `/115-files${query.size ? `?${query.toString()}` : ''}`;
};

export const toBreadcrumbs = (
  path: Pan115PathItem[] | undefined
): BreadcrumbEntry[] => [
  ROOT_ENTRY,
  ...(path ?? [])
    .filter((entry) => entry.cid !== ROOT_ENTRY.cid)
    .map((entry) => ({ cid: entry.cid, name: entry.name })),
];

const buildFileUrl = (pickCode: string, name?: string): string => {
  const normalizedPickCode = pickCode.trim();
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(normalizedPickCode)) {
    throw new TypeError('Invalid pickCode');
  }

  const url = new URL(
    getFileDownloadUrl(normalizedPickCode),
    window.location.origin
  );
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (token) url.searchParams.set('token', token);
  if (name) url.searchParams.set('name', name);
  return url.toString();
};

export const getFilePreviewUrl = (pickCode: string, name?: string): string =>
  buildFileUrl(pickCode, name);

export const downloadFile = (pickCode: string, name: string) => {
  const anchor = document.createElement('a');
  anchor.href = buildFileUrl(pickCode, name);
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
};

export const previewFile = (pickCode: string, name?: string): void => {
  window.open(getFilePreviewUrl(pickCode, name), '_blank', 'noopener');
};
