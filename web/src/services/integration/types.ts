export type PicProviderCategory = 1 | 2;

export interface PicProviderSummary {
  provider: string;
  providerName: string;
  category: PicProviderCategory;
  enabled: boolean;
}

export interface PicProviderStatus extends PicProviderSummary {
  available: boolean;
}

export type PicProviderRow = PicProviderSummary & {
  available: boolean | null;
};

export interface PicProviderCacheStats {
  provider: string;
  seriesCount: number;
  itemCount: number;
  localCount: number;
  taggedCount: number;
}

export interface ExternalGalleryImage {
  id: number;
  provider: string;
  providerName: string;
  category: PicProviderCategory;
  seriesId: string;
  title: string;
  position: number;
  width?: number;
  height?: number;
  favorite: boolean;
  publishedAt: string;
  url: string;
  remoteUrl?: string;
  cloudflareUrl?: string;
}

export interface ExternalGalleryFolder {
  provider: string;
  providerName: string;
  category: PicProviderCategory;
  seriesId: string;
  title: string;
  pageUrl: string;
  date: string;
  tags: string[];
  aiTags: string[];
  imageCount: number;
  coverImageId: number;
}

export interface ExternalGalleryImagesPage {
  items: ExternalGalleryImage[];
  total: number;
  page: number;
  pageSize: number;
  seed: number;
}

export interface ExternalGalleryFavoritesPage {
  items: ExternalGalleryImage[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExternalGalleryAlbumsPage {
  items: ExternalGalleryFolder[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExternalGalleryFolderDetail {
  folder: ExternalGalleryFolder;
  images: ExternalGalleryImage[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExternalGalleryFavoriteResult {
  fileId: number;
  favorite: boolean;
  cloudflareUrl?: string;
}

export interface ExternalGalleryCloudflareUploadResult {
  total: number;
  uploaded: number;
  queued: number;
  active: number;
  skipped: number;
}

export type PicCacheCleanupMode = 'all' | 'keepRecentDays';

export interface PicCacheCleanupResult {
  mode: PicCacheCleanupMode;
  deletedCount: number;
  deletedFiles: number;
  cutoffDate?: string;
  provider?: string;
}

export interface ExternalGalleryTrashResult {
  trashedImages: number;
  trashedFolders: number;
}

export interface PicAutoUpdateStatus {
  enabled: boolean;
  mailNotify: boolean;
  messageNotify: boolean;
  providers: string[];
  lastRunAt: number | null;
  nextRunAt: number | null;
  running: boolean;
}

export interface PicAutoUpdateRunResult {
  providers: string[];
  lastRunAt: number;
  nextRunAt: number | null;
}
