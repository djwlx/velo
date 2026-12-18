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

export interface PicCacheRange {
  startDate: string;
  endDate: string;
}

export type PicCacheJobState = 'running' | 'done' | 'failed';

export interface PicCacheJob {
  provider: string;
  state: PicCacheJobState;
  startDate: string;
  endDate: string;
  currentDate: string | null;
  processedDays: number;
  totalDays: number;
  cachedItems: number;
  startedAt: number;
  finishedAt?: number;
  error?: string;
}

export type PicCachePreset = 'custom' | 'previousWeek' | 'previousThreeMonths';

export interface PicProviderCacheStats {
  provider: string;
  cachedCount: number;
  localCount: number;
  taggedCount: number;
  ranges: PicCacheRange[];
  cachedFrom: string | null;
  cachedTo: string | null;
  job: PicCacheJob | null;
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
  publishedAt: string;
  url: string;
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

export interface ExternalGalleryDateGroup {
  date: string;
  imageCount: number;
  seriesCount: number;
  folders: ExternalGalleryFolder[];
  previewImages: ExternalGalleryImage[];
}

export interface ExternalGalleryDatesPage {
  items: ExternalGalleryDateGroup[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExternalGalleryDateImagesPage {
  date: string;
  items: ExternalGalleryImage[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExternalGalleryFoldersPage {
  date: string;
  items: ExternalGalleryFolder[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExternalGalleryFolderDetail {
  folder: ExternalGalleryFolder;
  images: ExternalGalleryImage[];
}

export interface PicTagJob {
  id: string;
  provider: string;
  state: 'running' | 'done' | 'failed';
  startDate: string;
  endDate: string;
  totalFolders: number;
  processedFolders: number;
  taggedFolders: number;
  failedFolders: number;
  currentFolder: string | null;
  currentStep: string | null;
  startedAt: number;
  finishedAt?: number;
  error?: string;
}

export interface ExternalLocalDownloadJob {
  state: 'running' | 'done' | 'failed';
  totalFolders: number;
  processedFolders: number;
  totalFiles: number;
  processedFiles: number;
  downloadedFiles: number;
  skippedFiles: number;
  failedFiles: number;
  currentFolder: string | null;
  currentFile: string | null;
  startedAt: number;
  finishedAt?: number;
  error?: string;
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
  startDate: string;
  endDate: string;
  lastRunAt: number;
  nextRunAt: number | null;
}
