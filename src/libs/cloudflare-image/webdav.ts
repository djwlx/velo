import { Buffer } from 'node:buffer';

import type { HttpClient } from './http.js';
import { encodePath, toBlob } from './request.js';
import type {
  CloudflareImageRequestOptions,
  CloudflareImageUploadInput,
  CloudflareImageWebDavOptions,
} from './types.js';

/** WebDAV API：使用单独配置的用户名和密码进行 Basic Auth。 */
export class WebDavAPI {
  private readonly authorization: string | null;

  constructor(
    private readonly http: HttpClient,
    credentials: CloudflareImageWebDavOptions = {},
  ) {
    const username = credentials.username?.trim() ?? '';
    const password = credentials.password ?? '';
    this.authorization = username
      ? `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`
      : null;
  }

  private buildHeaders(initHeaders?: HeadersInit): Headers {
    const headers = new Headers(initHeaders);
    if (!headers.has('Authorization')) {
      if (!this.authorization) throw new Error('WebDAV credentials are required');
      headers.set('Authorization', this.authorization);
    }
    return headers;
  }

  private davPath(path = ''): string {
    return `/dav/${encodePath(path)}`;
  }

  request(
    method: string,
    path = '',
    init: RequestInit = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<Response> {
    return this.http.requestRaw(
      this.davPath(path),
      { ...init, method, headers: this.buildHeaders(init.headers) },
      options,
    );
  }

  options(path = '', options: CloudflareImageRequestOptions = {}): Promise<Response> {
    return this.request('OPTIONS', path, {}, options);
  }

  propfind(
    path = '',
    options: CloudflareImageRequestOptions & {
      depth?: '0' | '1' | 'infinity';
      body?: string;
    } = {},
  ): Promise<Response> {
    const { depth = '1', body, ...requestOptions } = options;
    const headers: Record<string, string> = { Depth: depth };
    if (body !== undefined) headers['Content-Type'] = 'application/xml; charset=utf-8';
    return this.request(
      'PROPFIND',
      path,
      body !== undefined ? { headers, body } : { headers },
      requestOptions,
    );
  }

  get(path = '', options: CloudflareImageRequestOptions = {}): Promise<Response> {
    return this.request('GET', path, {}, options);
  }

  put(
    path: string,
    file: CloudflareImageUploadInput,
    options: CloudflareImageRequestOptions & { contentType?: string } = {},
  ): Promise<Response> {
    const { contentType, ...requestOptions } = options;
    const blob = toBlob(file, contentType);
    const headers = new Headers();
    if (blob.type) headers.set('Content-Type', blob.type);
    return this.request('PUT', path, { headers, body: blob }, requestOptions);
  }

  delete(path: string, options: CloudflareImageRequestOptions = {}): Promise<Response> {
    return this.request('DELETE', path, {}, options);
  }

  move(
    sourcePath: string,
    destinationPath: string,
    options: CloudflareImageRequestOptions & { overwrite?: boolean } = {},
  ): Promise<Response> {
    const { overwrite, ...requestOptions } = options;
    const headers = new Headers({
      Destination: `${this.http.baseUrl}/dav/${encodePath(destinationPath)}`,
      Overwrite: overwrite === false ? 'F' : 'T',
    });
    return this.request('MOVE', sourcePath, { headers }, requestOptions);
  }

  mkcol(path: string, options: CloudflareImageRequestOptions = {}): Promise<Response> {
    return this.request('MKCOL', path, {}, options);
  }
}
