import type { HttpClient } from './http.js';
import { encodePath, withQuery } from './request.js';
import type {
  CloudflareImageMoveBatchRequest,
  CloudflareImageMoveFileResponse,
  CloudflareImageMoveManyResponse,
} from './models.js';
import type { CloudflareImageRequestOptions } from './types.js';

/** 移动 API：移动单个文件、文件夹和批量移动。 */
export class MoveAPI {
  constructor(private readonly http: HttpClient) {}

  moveFile(
    filePath: string,
    dist = '',
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageMoveFileResponse> {
    return this.http.request(
      withQuery(`/api/manage/move/${encodePath(filePath)}`, { dist }),
      { method: 'GET' },
      options,
    );
  }

  moveFolder(
    folderPath: string,
    dist = '',
    options: CloudflareImageRequestOptions & { cursor?: string } = {},
  ): Promise<CloudflareImageMoveManyResponse> {
    const { cursor, ...requestOptions } = options;
    return this.http.request(
      withQuery(`/api/manage/move/${encodePath(folderPath)}`, {
        dist,
        folder: true,
        cursor,
      }),
      { method: 'GET' },
      requestOptions,
    );
  }

  moveBatch(
    body: CloudflareImageMoveBatchRequest,
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageMoveManyResponse> {
    return this.http.request(
      '/api/manage/batch/move',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }
}
