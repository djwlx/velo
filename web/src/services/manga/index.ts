import { request } from '@/utils/request';
import { ACCESS_TOKEN_KEY, API_BASE_URL } from '@/utils/request/client';

export type MangaProviderKey = 'picacg' | 'ehentai' | 'jmcomic';

export type MangaProviderSummary = {
  key: MangaProviderKey;
  name: string;
  configured: boolean;
  requiresAuth: boolean;
  identifier: string;
  username?: string;
  avatarUrl?: string;
  detail: string;
};

export type MangaSeriesSummary = {
  provider: MangaProviderKey;
  id: string;
  title: string;
  author?: string;
  coverUrl?: string;
  tags: string[];
  pageCount?: number;
  description?: string;
  pageUrl?: string;
};

export type MangaSeries = MangaSeriesSummary & {
  aliases?: string[];
  authors?: string[];
  artists?: string[];
  status?: string;
  publishedAt?: string;
};

export type MangaChapter = {
  provider: MangaProviderKey;
  id: string;
  seriesId: string;
  title: string;
  index: number;
  pageCount?: number;
  updatedAt?: string;
};

export type MangaPageTransform = {
  type: 'jm-scramble';
  segments: number;
  aid: string;
};

export type MangaPage = {
  provider: MangaProviderKey;
  index: number;
  url: string;
  transform?: MangaPageTransform;
};

export type MangaSearchResult = {
  provider: MangaProviderKey;
  providerName: string;
  page: number;
  total?: number;
  hasNext: boolean;
  items: MangaSeriesSummary[];
};

const localizeMangaImageUrl = (url: string): string => {
  if (!url.startsWith(`${API_BASE_URL}/manga/image`)) return url;
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token || url.includes('token=')) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}token=${encodeURIComponent(token)}`;
};

const mapMangaSummary = (summary: MangaSeriesSummary): MangaSeriesSummary =>
  summary.coverUrl
    ? { ...summary, coverUrl: localizeMangaImageUrl(summary.coverUrl) }
    : summary;

const mapMangaProvider = (
  provider: MangaProviderSummary
): MangaProviderSummary =>
  provider.avatarUrl
    ? {
        ...provider,
        avatarUrl: localizeMangaImageUrl(provider.avatarUrl),
      }
    : provider;

export const getMangaProviders = (options: { signal?: AbortSignal } = {}) =>
  request<{ providers: MangaProviderSummary[] }>('/manga/providers', {
    toast: false,
    signal: options.signal,
  }).then((response) => ({
    ...response,
    data: {
      ...response.data,
      providers: response.data.providers.map(mapMangaProvider),
    },
  }));

export type MangaProviderTestPayload = {
  email?: string;
  username?: string;
  password?: string;
  baseUrl?: string;
  cookie?: string;
};

export const testMangaProvider = (
  provider: MangaProviderKey,
  payload: MangaProviderTestPayload = {},
  options: { signal?: AbortSignal } = {}
) =>
  request<{ provider: MangaProviderKey; available: boolean; message?: string }>(
    `/manga/providers/${provider}/test`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      toast: false,
      signal: options.signal,
    }
  );

export const searchManga = (
  provider: MangaProviderKey,
  keyword: string,
  page = 1,
  options: { signal?: AbortSignal } = {}
) => {
  const query = new URLSearchParams({
    provider,
    keyword,
    page: String(page),
  });
  return request<MangaSearchResult>(`/manga/search?${query.toString()}`, {
    toast: false,
    signal: options.signal,
  }).then((response) => ({
    ...response,
    data: {
      ...response.data,
      items: response.data.items.map(mapMangaSummary),
    },
  }));
};

export const getMangaSeries = (
  provider: MangaProviderKey,
  id: string,
  options: { signal?: AbortSignal } = {}
) =>
  request<MangaSeries>(
    `/manga/providers/${provider}/series/${encodeURIComponent(id)}`,
    {
      toast: false,
      signal: options.signal,
    }
  ).then((response) => ({
    ...response,
    data: mapMangaSummary(response.data),
  }));

export const getMangaChapters = (
  provider: MangaProviderKey,
  id: string,
  options: { signal?: AbortSignal } = {}
) =>
  request<{
    provider: MangaProviderKey;
    seriesId: string;
    chapters: MangaChapter[];
  }>(`/manga/providers/${provider}/series/${encodeURIComponent(id)}/chapters`, {
    toast: false,
    signal: options.signal,
  });

export const getMangaPages = (
  provider: MangaProviderKey,
  chapterId: string,
  options: { signal?: AbortSignal } = {}
) =>
  request<{
    provider: MangaProviderKey;
    chapterId: string;
    pages: MangaPage[];
  }>(
    `/manga/providers/${provider}/chapters/${encodeURIComponent(chapterId)}/pages`,
    {
      toast: false,
      signal: options.signal,
    }
  ).then((response) => ({
    ...response,
    data: {
      ...response.data,
      pages: response.data.pages.map((page) => ({
        ...page,
        url: localizeMangaImageUrl(page.url),
      })),
    },
  }));
