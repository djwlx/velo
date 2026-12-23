import type {
  CloudflareImageRequestOptions,
  CloudflareImageUploadConfig,
  CloudflareImageUploadInput,
} from './types.js';

export type CloudflareImageUploadChannel =
  | 'telegram'
  | 'cfr2'
  | 's3'
  | 'discord'
  | 'huggingface'
  | 'webdav';

export type CloudflareImageUploadNameType = 'default' | 'index' | 'origin' | 'short';

export type CloudflareImageReturnFormat = 'default' | 'full';
export type CloudflareImageResponseFormat = 'array' | 'object';

export type CloudflareImageUploadResult = {
  src: string;
  publicUrl?: string;
  expiresAt?: number;
};

export type CloudflareImageUploadResponse =
  | CloudflareImageUploadResult
  | CloudflareImageUploadResult[];

export type CloudflareImageUploadQuery = {
  authCode?: string;
  uploadChannel?: CloudflareImageUploadChannel;
  channelName?: string;
  serverCompress?: boolean;
  autoRetry?: boolean;
  uploadNameType?: CloudflareImageUploadNameType;
  returnFormat?: CloudflareImageReturnFormat;
  responseFormat?: CloudflareImageResponseFormat;
  uploadFolder?: string;
  expire?: string;
};

export type CloudflareImageUploadOptions = CloudflareImageUploadQuery &
  CloudflareImageRequestOptions & {
    /** 上传文件名；传入 `File` 时默认使用 `File.name`，其他情况默认 `file` */
    filename?: string;
    /** 覆盖上传 MIME 类型；Blob 默认使用自身 `type` */
    contentType?: string;
  };

export type CloudflareImagePutMode = 'standard' | 'chunked' | 'huggingface';

export type CloudflareImagePutOptions = CloudflareImageUploadConfig &
  CloudflareImageRequestOptions & {
    authCode?: string;
    expire?: string;
    uploadNameType?: CloudflareImageUploadNameType;
    uploadChannel?: CloudflareImageUploadChannel;
    filename?: string;
    contentType?: string;
  };

export type CloudflareImagePutResult = {
  src: string;
  path: string;
  publicUrl?: string;
  expiresAt?: number;
  size: number;
  mode: CloudflareImagePutMode;
};

export type CloudflareImageChunkSessionInfo = {
  uploadId: string;
  originalFileName: string;
  totalChunks: number;
  uploadChannel: string;
};

export type CloudflareImageChunkInitResponse = {
  success: boolean;
  uploadId: string;
  sessionInfo: CloudflareImageChunkSessionInfo;
};

export type CloudflareImageChunkInitRequest = {
  originalFileName: string;
  originalFileType: string;
  totalChunks: number;
};

export type CloudflareImageChunkUploadQuery = {
  authCode?: string;
  uploadChannel?: CloudflareImageUploadChannel;
  channelName?: string;
};

export type CloudflareImageChunkInitQuery = CloudflareImageChunkUploadQuery & {
  expire?: string;
};

export type CloudflareImageChunkUploadFields = {
  file: CloudflareImageUploadInput;
  uploadId: string;
  chunkIndex: number;
  totalChunks: number;
  originalFileName: string;
  originalFileType: string;
};

export type CloudflareImageChunkUploadResponse = {
  success: boolean;
  message?: string;
  uploadId: string;
  chunkIndex: number;
};

export type CloudflareImageChunkMergeRequest = {
  uploadId: string;
  totalChunks: number;
  originalFileName: string;
  originalFileType: string;
};

export type CloudflareImageChunkMergeQuery = CloudflareImageChunkUploadQuery & {
  expire?: string;
  returnFormat?: CloudflareImageReturnFormat;
  responseFormat?: CloudflareImageResponseFormat;
  uploadFolder?: string;
};

export type CloudflareImageChunkCleanupRequest = {
  uploadId: string;
  totalChunks: number;
};

export type CloudflareImageSuccessResponse = {
  success: boolean;
  message?: string;
};

export type CloudflareImageHuggingFaceUploadUrlRequest = {
  fileName: string;
  fileType: string;
  fileSize: number;
  sha256: string;
  fileSample: string;
  channelName?: string;
  uploadNameType?: CloudflareImageUploadNameType;
  uploadFolder?: string;
};

export type CloudflareImageHuggingFaceUploadAction = {
  href: string;
  header: Record<string, string>;
};

export type CloudflareImageHuggingFaceUploadUrlResponse = {
  success: boolean;
  fullId: string;
  filePath: string;
  channelName: string;
  repo: string;
  needsLfs: boolean;
  alreadyExists: boolean;
  oid?: string;
  uploadAction?: CloudflareImageHuggingFaceUploadAction;
};

export type CloudflareImageHuggingFaceCommitRequest = {
  fullId: string;
  filePath: string;
  sha256: string;
  fileSize: number;
  fileName?: string;
  fileType?: string;
  channelName?: string;
};

export type CloudflareImageHuggingFaceCommitResponse = {
  success: boolean;
  src: string;
  publicUrl?: string;
  fileUrl?: string;
  fullId: string;
};

export type CloudflareImageFileQuery = {
  width?: number;
  height?: number;
  fit?: 'cover' | 'squeeze';
  fallback?: 'original';
  from?: 'admin';
};

export type CloudflareImageFileRequestOptions = CloudflareImageRequestOptions & {
  range?: string;
  referer?: string;
};

export type CloudflareImageDeleteItemResult = {
  fileId: string;
  success: boolean;
  existed: boolean;
  error: string;
  retryable?: boolean;
};

export type CloudflareImageDeleteFileResponse = {
  success: boolean;
  fileId: string;
  existed: boolean;
  error?: string;
};

export type CloudflareImageDeleteBatchRequest = {
  fileIds?: string[];
  folder?: string;
  paged?: boolean;
  cursor?: string;
};

export type CloudflareImageDeleteManyResponse = {
  success: boolean;
  hasMore?: boolean;
  nextCursor?: string;
  indexPending?: boolean;
  deleted?: string[];
  missing?: string[];
  failed?: Array<string | { fileId: string; error: string }>;
  details?: CloudflareImageDeleteItemResult[];
  error?: string;
};

export type CloudflareImageMoveFileResponse = {
  fileId: string;
  newFileId: string;
  success: boolean;
  cleanupPending?: boolean;
  indexPending?: boolean;
  error?: string;
};

export type CloudflareImageMoveBatchRequest = {
  dist: string;
  fileIds?: string[];
  folder?: string;
  paged?: boolean;
  cursor?: string;
};

export type CloudflareImageMoveItemResult = {
  fileId: string;
  newFileId: string;
  success: boolean;
  error?: string;
  retryable?: boolean;
  cleanupPending?: boolean;
};

export type CloudflareImageMoveManyResponse = {
  success: boolean;
  processed?: Array<{ fileId: string; newFileId: string }>;
  failed?: string[];
  details?: CloudflareImageMoveItemResult[];
  hasMore?: boolean;
  nextCursor?: string | null;
  indexPending?: boolean;
  cleanupPending?: boolean;
  error?: string;
};

export type CloudflareImageListAction =
  | 'rebuild'
  | 'info'
  | 'merge-operations'
  | 'delete-operations'
  | 'index-storage-stats';

export type CloudflareImageListQuery = {
  start?: number;
  count?: number;
  sum?: boolean;
  recursive?: boolean;
  dir?: string;
  search?: string;
  includeTags?: string;
  excludeTags?: string;
  channel?: string;
  channelName?: string;
  listType?: string;
  accessStatus?: string;
  label?: string;
  fileType?: string;
  action?: CloudflareImageListAction;
};

export type CloudflareImageListFile = {
  name: string;
  metadata: {
    Channel?: string;
    TimeStamp?: string;
    'File-Mime'?: string;
    'File-Size'?: string;
    [key: string]: unknown;
  };
};

export type CloudflareImageListResponse = {
  files: CloudflareImageListFile[];
  directories: string[];
  totalCount: number;
  returnedCount: number;
  indexLastUpdated: string;
  isIndexedResponse: boolean;
};

export type CloudflareImageSumResponse = {
  sum: number;
  indexLastUpdated: string;
};

export type CloudflareImageIndexInfoResponse = {
  totalFiles?: number;
  lastUpdated?: string;
  channelStats?: Record<string, number>;
  directoryStats?: Record<string, number>;
  typeStats?: Record<string, number>;
  oldestFile?: unknown;
  newestFile?: unknown;
  [key: string]: unknown;
};

export type CloudflareImageRandomType = 'path' | 'img' | 'url';
export type CloudflareImageRandomForm = 'json' | 'text';
export type CloudflareImageRandomOrientation = 'landscape' | 'portrait' | 'square' | 'auto';

export type CloudflareImageRandomQuery = {
  /** 文件类型过滤，多个使用逗号分隔，例如 `image,video` */
  content?: string;
  type?: CloudflareImageRandomType;
  form?: CloudflareImageRandomForm;
  dir?: string;
  orientation?: CloudflareImageRandomOrientation;
};

export type CloudflareImageRandomResponse = {
  url: string;
};

export type CloudflareImageTokenPermission = 'upload' | 'delete' | 'list' | 'manage';

export type CloudflareImageApiToken = {
  id: string;
  name: string;
  token?: string;
  owner: string;
  permissions: CloudflareImageTokenPermission[];
  createdAt: string;
  updatedAt: string;
  expiresAt: string | null;
  autoDelete: boolean;
};

export type CloudflareImageTokenListResponse = {
  tokens: CloudflareImageApiToken[];
};

export type CloudflareImageTokenCreateRequest = {
  name: string;
  permissions: CloudflareImageTokenPermission[];
  owner: string;
  expiresAt?: string | null;
  autoDelete?: boolean;
};

export type CloudflareImageTokenCreated = CloudflareImageApiToken & {
  token: string;
};

export type CloudflareImageTokenUpdateRequest = {
  tokenId: string;
  permissions: CloudflareImageTokenPermission[];
  expiresAt?: string | null;
  autoDelete?: boolean;
};

export type CloudflareImageTokenUpdateResponse = {
  success: boolean;
  message: string;
  token?: CloudflareImageApiToken;
};

export type CloudflareImageChannel = {
  name: string;
  type: string;
};

export type CloudflareImageChannelsResponse = {
  telegram: CloudflareImageChannel[];
  cfr2: CloudflareImageChannel[];
  s3: CloudflareImageChannel[];
  discord: CloudflareImageChannel[];
  huggingface: CloudflareImageChannel[];
  webdav: CloudflareImageChannel[];
  [key: string]: CloudflareImageChannel[];
};
