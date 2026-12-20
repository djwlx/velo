import { findPicProvider } from '../providers/index.js';
import type { PicCategory } from '../types.js';

export type RandomPicQuery = {
  category?: PicCategory;
  keyword?: string;
  provider?: string;
};

export type RandomPicQueryError = 'invalidCategory' | 'invalidProvider' | 'invalidRequest';

export type ParsedRandomPicQuery =
  | { ok: true; value: RandomPicQuery }
  | { ok: false; message: RandomPicQueryError };

export function parseRandomPicQuery(input: {
  category?: string;
  keyword?: string;
  provider?: string;
}): ParsedRandomPicQuery {
  const rawCategory = input.category?.trim();
  let category: PicCategory | undefined;
  if (rawCategory) {
    if (rawCategory === '1') category = 1;
    else if (rawCategory === '2') category = 2;
    else return { ok: false, message: 'invalidCategory' };
  }

  const keyword = input.keyword?.trim() || undefined;
  if (keyword && keyword.length > 200) return { ok: false, message: 'invalidRequest' };

  const rawProvider = input.provider?.trim() || undefined;
  let providerKey: string | undefined;
  if (rawProvider) {
    const provider = findPicProvider(rawProvider);
    if (!provider) return { ok: false, message: 'invalidProvider' };
    if (category && provider.category !== category) {
      return { ok: false, message: 'invalidProvider' };
    }
    providerKey = provider.key;
  }

  return {
    ok: true,
    value: {
      ...(category ? { category } : {}),
      ...(keyword ? { keyword } : {}),
      ...(providerKey ? { provider: providerKey } : {}),
    },
  };
}

export const PIC_SEARCH_MAX_PAGE_SIZE = 100;

export type PicSearchQuery = RandomPicQuery & {
  page: number;
  pageSize: number;
};

export type PicSearchQueryError = RandomPicQueryError | 'invalidPagination';

export type ParsedPicSearchQuery =
  | { ok: true; value: PicSearchQuery }
  | { ok: false; message: PicSearchQueryError };

export function parsePicSearchQuery(input: {
  category?: string;
  keyword?: string;
  provider?: string;
  page?: string;
  pageSize?: string;
}): ParsedPicSearchQuery {
  const parsed = parseRandomPicQuery(input);
  if (!parsed.ok) return parsed;

  const rawPage = input.page?.trim();
  const rawPageSize = input.pageSize?.trim();
  const page = rawPage ? Number(rawPage) : 1;
  const pageSize = rawPageSize ? Number(rawPageSize) : 20;
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > PIC_SEARCH_MAX_PAGE_SIZE
  ) {
    return { ok: false, message: 'invalidPagination' };
  }

  return {
    ok: true,
    value: {
      ...parsed.value,
      page,
      pageSize,
    },
  };
}
