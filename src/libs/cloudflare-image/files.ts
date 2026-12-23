import type { HttpClient } from './http.js';
import { encodePath, withQuery } from './request.js';
import type {
  CloudflareImageFileQuery,
  CloudflareImageFileRequestOptions,
} from './models.js';
import type { CloudflareImageRequestOptions } from './types.js';

function toRequestOptions(
  options: CloudflareImageFileRequestOptions,
): CloudflareImageRequestOptions {
  return {
    ...(options.signal ? { signal: options.signal } : {}),
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
  };
}

function buildFileInit(
  options: CloudflareImageFileRequestOptions,
  method: 'GET' | 'HEAD' = 'GET',
): RequestInit {
  const headers = new Headers();
  if (options.range) headers.set('Range', options.range);
  if (options.referer) headers.set('Referer', options.referer);
  return { method, headers };
}

/** 读取 API：读取文件内容、HEAD 请求、Range 和图片尺寸处理。 */
export class FilesAPI {
  constructor(private readonly http: HttpClient) {}

  get(
    filePath: string,
    query: CloudflareImageFileQuery = {},
    options: CloudflareImageFileRequestOptions = {},
  ): Promise<Blob> {
    return this.http.requestBlob(
      withQuery(`/file/${encodePath(filePath)}`, query),
      buildFileInit(options),
      toRequestOptions(options),
    );
  }

  getResponse(
    filePath: string,
    query: CloudflareImageFileQuery = {},
    options: CloudflareImageFileRequestOptions = {},
  ): Promise<Response> {
    return this.http.requestRaw(
      withQuery(`/file/${encodePath(filePath)}`, query),
      buildFileInit(options),
      toRequestOptions(options),
    );
  }

  head(
    filePath: string,
    query: CloudflareImageFileQuery = {},
    options: CloudflareImageFileRequestOptions = {},
  ): Promise<Response> {
    return this.http.requestRaw(
      withQuery(`/file/${encodePath(filePath)}`, query),
      buildFileInit(options, 'HEAD'),
      toRequestOptions(options),
    );
  }
}
