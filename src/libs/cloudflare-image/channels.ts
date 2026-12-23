import type { HttpClient } from './http.js';
import { withQuery } from './request.js';
import type { CloudflareImageChannelsResponse } from './models.js';
import type { CloudflareImageRequestOptions } from './types.js';

/** 上传渠道列表 API。 */
export class ChannelsAPI {
  constructor(private readonly http: HttpClient) {}

  list(
    options: CloudflareImageRequestOptions & { includeDisabled?: boolean } = {},
  ): Promise<CloudflareImageChannelsResponse> {
    const { includeDisabled, ...requestOptions } = options;
    return this.http.request(
      withQuery('/api/channels', { includeDisabled }),
      { method: 'GET' },
      requestOptions,
    );
  }
}
