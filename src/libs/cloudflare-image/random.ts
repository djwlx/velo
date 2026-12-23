import type { HttpClient } from './http.js';
import { withQuery } from './request.js';
import type {
  CloudflareImageRandomQuery,
  CloudflareImageRandomResponse,
} from './models.js';
import type { CloudflareImageRequestOptions } from './types.js';

/** 随机图 API。 */
export class RandomAPI {
  constructor(private readonly http: HttpClient) {}

  request(
    query: CloudflareImageRandomQuery = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<Response> {
    return this.http.requestRaw(withQuery('/random', query), { method: 'GET' }, options);
  }

  get(
    query: Omit<CloudflareImageRandomQuery, 'form'> = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageRandomResponse> {
    return this.http.request(
      withQuery('/random', { ...query, form: 'json' }),
      { method: 'GET' },
      options,
    );
  }

  getText(
    query: Omit<CloudflareImageRandomQuery, 'form' | 'type'> = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<string> {
    return this.http.requestText(
      withQuery('/random', { ...query, form: 'text' }),
      { method: 'GET' },
      options,
    );
  }

  getImage(
    query: Omit<CloudflareImageRandomQuery, 'form' | 'type'> = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<Blob> {
    return this.http.requestBlob(
      withQuery('/random', { ...query, type: 'img' }),
      { method: 'GET' },
      options,
    );
  }
}
