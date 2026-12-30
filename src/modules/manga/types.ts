export type MangaProviderKey = 'picacg' | 'ehentai' | 'jmcomic';

export type ProviderRequestOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
};

export type ProviderSearchOptions = ProviderRequestOptions & {
  keyword: string;
  page?: number;
};

export type ProviderSeriesSummary = {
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

export type ProviderSeries = ProviderSeriesSummary & {
  aliases?: string[];
  authors?: string[];
  artists?: string[];
  status?: string;
  publishedAt?: string;
};

export type ProviderChapter = {
  provider: MangaProviderKey;
  id: string;
  seriesId: string;
  title: string;
  index: number;
  pageCount?: number;
  updatedAt?: string;
};

export type ProviderPageTransform = {
  type: 'jm-scramble';
  segments: number;
  aid: string;
};

export type ProviderPage = {
  provider: MangaProviderKey;
  index: number;
  /** Direct image URL for Pica/JM, or the page view URL for E-Hentai. */
  url: string;
  transform?: ProviderPageTransform;
};

export type ProviderSearchResult = {
  provider: MangaProviderKey;
  providerName: string;
  page: number;
  total?: number;
  hasNext: boolean;
  items: ProviderSeriesSummary[];
};

export type ProviderConnectionResult = {
  available: boolean;
  message?: string;
  avatarUrl?: string;
};

export type ProviderImageResult = {
  data: Uint8Array;
  contentType: string;
};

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
