import { request } from '@/utils/request';
import { ACCESS_TOKEN_KEY, API_BASE_URL } from '@/utils/request/client';

export type MangaProviderKey = 'picacg' | 'ehentai' | 'jmcomic';
export type MangaLibraryProvider = MangaProviderKey | 'local';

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
  bookCount?: number;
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

export type MangaDownloadQuality = string;

export type MangaQualityOption = {
  value: string;
  label: string;
  description?: string;
};

export type MangaLibrarySource = {
  provider: MangaLibraryProvider;
  providerName: string;
  seriesId: string;
  title: string;
};

export type MangaLibraryDownloadedChapter = {
  id: string;
  title: string;
  index: number;
};

export type MangaLibrarySeries = {
  localSeriesId: string;
  provider: MangaLibraryProvider;
  providerName: string;
  seriesId: string;
  title: string;
  seriesUrl: string;
  coverUrl?: string;
  localCoverPath?: string;
  description: string;
  tags: string[];
  authors: string[];
  status: string;
  publisher: string;
  sources: MangaLibrarySource[];
  chapterCount: number;
  localChapterCount: number;
  downloadedCount: number;
  failedCount: number;
  lastError: string;
  metadataMissing: boolean;
  organized: boolean;
  downloadedChapters: MangaLibraryDownloadedChapter[];
  updatePending: boolean;
  updatedAt: number;
};

export type MangaLibraryChapterComicInfo = {
  hasComicInfo: boolean;
  rawXml?: string;
  series?: string;
  title?: string;
  number?: number;
  summary?: string;
  tags: string[];
  authors: string[];
  publisher?: string;
  status?: string;
};

export type MangaLibraryChapter = {
  id: number;
  provider: MangaLibraryProvider;
  seriesId: string;
  chapterId: string;
  title: string;
  index: number;
  pageCount?: number;
  quality: string;
  localPath?: string;
  localCoverPath?: string;
  downloadStatus: string;
  downloadError: string;
  origin: 'managed' | 'local';
  fileSize?: number;
  downloadedAt?: number;
  comicInfo?: MangaLibraryChapterComicInfo;
};

export type MangaLibraryListResult = {
  items: MangaLibrarySeries[];
  total: number;
  page: number;
  pageSize: number;
};

export type MangaLibrarySeriesDetail = {
  series: MangaLibrarySeries;
  chapters: MangaLibraryChapter[];
};

export type MangaLibraryStructureChapter = {
  id: number;
  index: number;
  title: string;
  localPath: string;
  kind: 'cbz' | 'folder' | 'missing';
  exists: boolean;
  hasComicInfo: boolean;
  pageCount: number;
};

export type MangaLibraryStructureEntry = {
  name: string;
  kind: 'file' | 'directory';
  size?: number;
  role: 'seriesJson' | 'cover' | 'chapter' | 'other';
  chapterId?: number;
};

export type MangaLibraryStructure = {
  localSeriesId: string;
  directory?: string;
  directoryExists: boolean;
  seriesJson: { exists: boolean; valid: boolean };
  cover: { exists: boolean; fileName?: string };
  chapters: MangaLibraryStructureChapter[];
  entries: MangaLibraryStructureEntry[];
  komgaReady: boolean;
};

export type MangaLibraryKomgaResult = {
  syncedSeriesFiles: number;
  updatedChapters: number;
  cover: boolean;
  structure: MangaLibraryStructure;
};

export type MangaLibraryChapterPages = {
  chapterId: number;
  title: string;
  pageCount: number;
  pages: Array<{ index: number; name: string }>;
};

export type MangaFollowSeries = {
  followId: string;
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
  title: string;
  seriesUrl: string;
  coverUrl?: string;
  description: string;
  tags: string[];
  authors: string[];
  status: string;
  publisher: string;
  quality: string;
  includedCount: number;
  downloadedCount: number;
  downloadedChapters: MangaLibraryDownloadedChapter[];
  updatePending: boolean;
  updatedAt: number;
};

export type MangaFollowListResult = {
  items: MangaFollowSeries[];
  total: number;
  page: number;
  pageSize: number;
};

export type MangaFollowUpdateChapter = {
  id: string;
  title: string;
  index: number;
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
};

export type MangaFollowUpdateSource = {
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
  newChapterCount: number;
};

export type MangaFollowUpdateCheckItem = {
  followId: string;
  provider: MangaProviderKey;
  providerName: string;
  seriesId: string;
  title: string;
  quality: string;
  newChapterCount: number;
  newChapters: MangaFollowUpdateChapter[];
  sources: MangaFollowUpdateSource[];
};

export type MangaFollowUpdateFailure = {
  followId: string;
  provider: string;
  seriesId: string;
  title: string;
  message: string;
};

export type MangaFollowUpdateCheckResult = {
  checked: number;
  skipped: number;
  updates: MangaFollowUpdateCheckItem[];
  failures: MangaFollowUpdateFailure[];
};

export type MangaFollowUpdateStartResult = {
  started: Array<{
    followId: string;
    provider: MangaProviderKey;
    seriesId: string;
    title: string;
    batchId: string;
    taskId: string;
  }>;
  failed: Array<{
    followId: string;
    provider: string;
    seriesId: string;
    title: string;
    message: string;
  }>;
};

export type StartMangaDownloadResult = {
  batchId: string;
  taskId: string;
  localSeriesId: string;
  seriesTitle: string;
  chapterCount: number;
};

export type MangaImageLimit = {
  used: number;
  total: number;
  remaining: number;
  resetCostGp?: number;
  restricted: boolean;
};

export type MangaDownloadInfo = {
  provider: MangaProviderKey;
  quality: string;
  gpRequired: boolean;
  loginRequired: boolean;
  loggedIn: boolean;
  gpBalance?: number;
  credits?: number;
  costGp?: number | null;
  costLabel?: string;
  sufficient?: boolean | null;
  imageLimit?: MangaImageLimit;
};

const localizeMangaImageUrl = (url: string): string => {
  if (!url.startsWith(`${API_BASE_URL}/manga/image`)) return url;
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token || url.includes('token=')) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}token=${encodeURIComponent(token)}`;
};

const mapMangaSummary = <T extends MangaSeriesSummary>(summary: T): T =>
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

export const getMangaQualities = (
  provider: MangaProviderKey,
  options: { signal?: AbortSignal } = {}
) => {
  const params = new URLSearchParams({ provider });
  return request<{
    provider: MangaProviderKey;
    qualities: MangaQualityOption[];
  }>(`/manga/qualities?${params.toString()}`, {
    toast: false,
    signal: options.signal,
  });
};

export const getMangaDownloadInfo = (
  provider: MangaProviderKey,
  seriesId: string,
  quality: string,
  options: { signal?: AbortSignal } = {}
) => {
  const params = new URLSearchParams({ provider, seriesId, quality });
  return request<MangaDownloadInfo>(
    `/manga/download-info?${params.toString()}`,
    { toast: false, signal: options.signal }
  );
};

export type MangaLibraryFilter = 'organized' | 'unorganized';

export const listMangaLibrary = (
  options: {
    keyword?: string;
    filter?: MangaLibraryFilter;
    page?: number;
    pageSize?: number;
    signal?: AbortSignal;
  } = {}
) => {
  const params = new URLSearchParams();
  if (options.keyword?.trim()) params.set('keyword', options.keyword.trim());
  if (options.filter) params.set('filter', options.filter);
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));
  const query = params.toString();
  return request<MangaLibraryListResult>(
    `/manga/library${query ? `?${query}` : ''}`,
    { toast: false, signal: options.signal }
  );
};

export const getMangaLibrarySeries = (
  localSeriesId: string,
  options: { signal?: AbortSignal } = {}
) => {
  const params = new URLSearchParams({ localSeriesId });
  return request<MangaLibrarySeriesDetail>(
    `/manga/library/series?${params.toString()}`,
    { toast: false, signal: options.signal }
  );
};

export const updateMangaLibraryMetadata = (
  localSeriesId: string,
  input: {
    title: string;
    description: string;
    tags: string[];
    authors?: string[];
    status?: string;
    publisher?: string;
  }
) =>
  request<MangaLibrarySeriesDetail>('/manga/library/series/metadata', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ localSeriesId, ...input }),
  });

export const getMangaLibraryStructure = (
  localSeriesId: string,
  options: { signal?: AbortSignal } = {}
) => {
  const params = new URLSearchParams({ localSeriesId });
  return request<MangaLibraryStructure>(
    `/manga/library/series/structure?${params.toString()}`,
    { toast: false, signal: options.signal }
  );
};

export const updateMangaLibraryCover = (localSeriesId: string, file: File) => {
  const body = new FormData();
  body.append('localSeriesId', localSeriesId);
  body.append('file', file);
  return request<MangaLibrarySeriesDetail>('/manga/library/series/cover', {
    method: 'POST',
    body,
  });
};

export const generateMangaLibraryKomgaData = (localSeriesId: string) =>
  request<MangaLibraryKomgaResult>('/manga/library/series/komga', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ localSeriesId }),
  });

export const deleteMangaLibrarySeries = (localSeriesId: string) =>
  request<{ deletedChapters: number }>('/manga/library/series', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ localSeriesId }),
  });

export const deleteMangaLibraryChapter = (chapterId: number) =>
  request<{ deletedChapters: number }>(`/manga/library/chapter/${chapterId}`, {
    method: 'DELETE',
  });

export const listMangaFollows = (
  options: {
    keyword?: string;
    filter?: 'pendingUpdate';
    page?: number;
    pageSize?: number;
    signal?: AbortSignal;
  } = {}
) => {
  const params = new URLSearchParams();
  if (options.keyword?.trim()) params.set('keyword', options.keyword.trim());
  if (options.filter) params.set('filter', options.filter);
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));
  const query = params.toString();
  return request<MangaFollowListResult>(
    `/manga/follow${query ? `?${query}` : ''}`,
    { toast: false, signal: options.signal }
  ).then((response) => ({
    ...response,
    data: {
      ...response.data,
      items: response.data.items.map((item) =>
        item.coverUrl
          ? { ...item, coverUrl: localizeMangaImageUrl(item.coverUrl) }
          : item
      ),
    },
  }));
};

export const addMangaFollow = (input: {
  provider: MangaProviderKey;
  seriesId: string;
  quality?: string;
}) =>
  request<MangaFollowSeries>('/manga/follow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

export const setMangaFollowChapters = (
  followId: string,
  chapterIds: string[]
) =>
  request<MangaFollowSeries>('/manga/follow/chapters', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ followId, chapterIds }),
  });

export const deleteMangaFollow = (followId: string) =>
  request<{ deletedChapters: number }>('/manga/follow', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ followId }),
  });

export const checkMangaFollowUpdates = () =>
  request<MangaFollowUpdateCheckResult>('/manga/follow/check-updates', {
    method: 'POST',
  });

export const startMangaFollowUpdates = (
  items: Array<{
    followId: string;
    chapterIds?: string[];
  }>
) =>
  request<MangaFollowUpdateStartResult>('/manga/follow/update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });

export const downloadMangaFollow = (input: {
  followId?: string;
  provider?: MangaProviderKey;
  seriesId?: string;
  quality?: MangaDownloadQuality;
  chapterIds?: string[];
}) =>
  request<StartMangaDownloadResult>('/manga/follow/download', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

export const getMangaLibraryChapterPages = (
  chapterId: number,
  options: { signal?: AbortSignal } = {}
) =>
  request<MangaLibraryChapterPages>(
    `/manga/library/chapter/${chapterId}/pages`,
    { toast: false, signal: options.signal }
  );

export const getMangaLibraryChapterPageUrl = (
  chapterId: number,
  pageIndex: number
): string => {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  const query = token ? `?token=${encodeURIComponent(token)}` : '';
  return `${API_BASE_URL}/manga/library/chapter/${chapterId}/page/${pageIndex}${query}`;
};

export const getMangaLocalCoverUrl = (localSeriesId: string): string => {
  const params = new URLSearchParams({ localSeriesId });
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (token) params.set('token', token);
  return `${API_BASE_URL}/manga/library/cover?${params.toString()}`;
};

export type MangaLibraryScanResult = {
  roots: number;
  seriesCount: number;
  chapterCount: number;
  addedChapters: number;
  updatedChapters: number;
  removedChapters: number;
  errors: Array<{ path: string; message: string }>;
};

export const getMangaLibraryRoots = () =>
  request<{ roots: string[] }>('/manga/library/roots', { toast: false });

export const saveMangaLibraryRoots = (roots: string[]) =>
  request<{ roots: string[] }>('/manga/library/roots', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roots }),
  });

export const scanMangaLibrary = () =>
  request<MangaLibraryScanResult>('/manga/library/scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

export const generateMangaLibrarySeriesJson = (
  localSeriesId: string,
  chapterId: number
) =>
  request<MangaLibrarySeriesDetail>('/manga/library/series/json-from-chapter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ localSeriesId, chapterId }),
  });

export const setMangaLibraryCoverFromChapterPage = (
  chapterId: number,
  pageIndex: number
) =>
  request<MangaLibrarySeriesDetail>(
    '/manga/library/chapter/' + chapterId + '/cover',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pageIndex }),
    }
  );

export const updateMangaLibraryChapterComicInfo = (
  chapterId: number,
  xml: string
) =>
  request<MangaLibrarySeriesDetail>(
    '/manga/library/chapter/' + chapterId + '/comicinfo',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ xml }),
    }
  );

export const renameMangaLibraryChapterFiles = (localSeriesId: string) =>
  request<MangaLibrarySeriesDetail>('/manga/library/series/rename-chapters', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ localSeriesId }),
  });

export type MangaLibraryOrganizeOptions = {
  categories: string[];
  seriesName: string;
  targetRoot: string;
};

export const getMangaLibraryOrganizeOptions = (
  localSeriesId: string,
  options: { signal?: AbortSignal } = {}
) => {
  const params = new URLSearchParams({ localSeriesId });
  return request<MangaLibraryOrganizeOptions>(
    `/manga/library/series/organize-options?${params.toString()}`,
    { toast: false, signal: options.signal }
  );
};

export const organizeMangaLibrarySeries = (
  localSeriesId: string,
  category: string
) =>
  request<MangaLibrarySeriesDetail>('/manga/library/series/organize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ localSeriesId, category }),
  });

export type MangaImageQualityStats = {
  width: number;
  height: number;
  format: string;
  bytes: number;
  megapixels: number;
};

export type MangaChapterQualitySide = {
  chapterId: string;
  pageCount: number;
  image: MangaImageQualityStats;
};

export type MangaLibraryQualityCompare = {
  localSeriesId: string;
  provider: MangaProviderKey;
  providerName: string;
  quality: string;
  local: MangaChapterQualitySide;
  remote: MangaChapterQualitySide;
};

export const compareMangaLibraryQuality = (input: {
  localSeriesId: string;
  localChapterId: number;
  provider: MangaProviderKey;
  remoteChapterId: string;
  quality: string;
}) =>
  request<MangaLibraryQualityCompare>('/manga/library/series/quality-compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
