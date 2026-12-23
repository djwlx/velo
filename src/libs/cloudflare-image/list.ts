import type { HttpClient } from './http.js';
import { withQuery } from './request.js';
import type {
  CloudflareImageIndexInfoResponse,
  CloudflareImageListQuery,
  CloudflareImageListResponse,
  CloudflareImageSumResponse,
} from './models.js';
import type { CloudflareImageRequestOptions } from './types.js';

export type CloudflareImageActionResponse = Record<string, unknown>;

/** 列出 API：文件查询、统计、筛选以及维护索引相关操作。 */
export class ListAPI {
  constructor(private readonly http: HttpClient) {}

  list<T = CloudflareImageListResponse>(
    query: CloudflareImageListQuery = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/manage/list', query),
      { method: 'GET' },
      options,
    );
  }

  sum(
    query: Omit<CloudflareImageListQuery, 'count' | 'sum' | 'action'> = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageSumResponse> {
    return this.list<CloudflareImageSumResponse>(
      { ...query, count: -1, sum: true },
      options,
    );
  }

  rebuildIndex(
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageActionResponse> {
    return this.list<CloudflareImageActionResponse>({ action: 'rebuild' }, options);
  }

  getIndexInfo(
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageIndexInfoResponse> {
    return this.list<CloudflareImageIndexInfoResponse>({ action: 'info' }, options);
  }

  getIndexStorageStats(
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageActionResponse> {
    return this.list<CloudflareImageActionResponse>(
      { action: 'index-storage-stats' },
      options,
    );
  }

  mergeOperations(
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageActionResponse> {
    return this.list<CloudflareImageActionResponse>(
      { action: 'merge-operations' },
      options,
    );
  }

  clearDeleteOperations(
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageActionResponse> {
    return this.list<CloudflareImageActionResponse>(
      { action: 'delete-operations' },
      options,
    );
  }
}
