import type { HttpClient } from './http.js';
import { encodePath, withQuery } from './request.js';
import type {
  CloudflareImageDeleteBatchRequest,
  CloudflareImageDeleteFileResponse,
  CloudflareImageDeleteManyResponse,
} from './models.js';
import type { CloudflareImageRequestOptions } from './types.js';

/** 删除 API：删除单个文件、文件夹和批量删除。 */
export class DeleteAPI {
  constructor(private readonly http: HttpClient) {}

  deleteFile(
    filePath: string,
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageDeleteFileResponse> {
    return this.http.request(
      `/api/manage/delete/${encodePath(filePath)}`,
      { method: 'GET' },
      options,
    );
  }

  deleteFolder(
    folderPath: string,
    options: CloudflareImageRequestOptions & { cursor?: string } = {},
  ): Promise<CloudflareImageDeleteManyResponse> {
    const { cursor, ...requestOptions } = options;
    return this.http.request(
      withQuery(`/api/manage/delete/${encodePath(folderPath)}`, {
        folder: true,
        cursor,
      }),
      { method: 'GET' },
      requestOptions,
    );
  }

  deleteBatch(
    body: CloudflareImageDeleteBatchRequest,
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageDeleteManyResponse> {
    return this.http.request(
      '/api/manage/delete/batch',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }
}
