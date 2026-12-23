import type { HttpClient } from './http.js';
import { withQuery } from './request.js';
import type {
  CloudflareImageSuccessResponse,
  CloudflareImageTokenCreateRequest,
  CloudflareImageTokenCreated,
  CloudflareImageTokenListResponse,
  CloudflareImageTokenUpdateRequest,
  CloudflareImageTokenUpdateResponse,
} from './models.js';
import type { CloudflareImageRequestOptions } from './types.js';

/** Token 管理 API。 */
export class TokensAPI {
  constructor(private readonly http: HttpClient) {}

  list(options: CloudflareImageRequestOptions = {}): Promise<CloudflareImageTokenListResponse> {
    return this.http.request('/api/manage/apiTokens', { method: 'GET' }, options);
  }

  create(
    body: CloudflareImageTokenCreateRequest,
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageTokenCreated> {
    return this.http.request(
      '/api/manage/apiTokens',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  update(
    body: CloudflareImageTokenUpdateRequest,
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageTokenUpdateResponse> {
    return this.http.request(
      '/api/manage/apiTokens',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  delete(
    tokenId: string,
    options: CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageSuccessResponse> {
    return this.http.request(
      withQuery('/api/manage/apiTokens', { id: tokenId }),
      { method: 'DELETE' },
      options,
    );
  }
}
