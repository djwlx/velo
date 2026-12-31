export type MangaProviderKey = 'picacg' | 'ehentai' | 'jmcomic';

export type ProviderRequestOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Provider-specific image quality value used when fetching pages or images. */
  quality?: string;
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
  bookCount?: number;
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

export type ProviderImageLimit = {
  used: number;
  total: number;
  remaining: number;
  resetCostGp?: number;
  restricted: boolean;
};

export type ProviderDownloadInfo = {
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
  imageLimit?: ProviderImageLimit;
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

export type MangaLibraryProvider = MangaProviderKey | 'local';

export type MangaLibraryDownloadedChapter = {
  id: string;
  title: string;
  index: number;
};

export type MangaLibrarySource = {
  provider: MangaLibraryProvider;
  providerName: string;
  seriesId: string;
  title: string;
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

export type MangaLibraryFilter = 'organized' | 'unorganized';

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
