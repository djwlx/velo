import type { HttpClient } from './http.js';
import type {
  AstrBotNameRequest,
  AstrBotT2iTemplateContentRequest,
  AstrBotT2iTemplateRequest,
} from './models.js';
import { encodePathSegment } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 T2I 接口。 */
export class T2iAPI {
  constructor(private readonly http: HttpClient) {}

  /** List text-to-image templates */
  listT2iTemplates<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/t2i/templates', { method: 'GET' }, options);
  }

  /** Create a text-to-image template */
  createT2iTemplate<T = unknown>(
    body: AstrBotT2iTemplateRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/t2i/templates',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get active text-to-image template */
  getActiveT2iTemplate<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/t2i/templates/active', { method: 'GET' }, options);
  }

  /** Set active text-to-image template */
  setActiveT2iTemplate<T = unknown>(
    body: AstrBotNameRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/t2i/templates/active',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Reset the default text-to-image template */
  resetDefaultT2iTemplate<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/t2i/templates/default/reset', { method: 'POST' }, options);
  }

  /** Get a text-to-image template */
  getT2iTemplate<T = unknown>(name: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/t2i/templates/${encodePathSegment(name)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Update a text-to-image template */
  updateT2iTemplate<T = unknown>(
    name: string,
    body: AstrBotT2iTemplateContentRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/t2i/templates/${encodePathSegment(name)}`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a text-to-image template */
  deleteT2iTemplate<T = unknown>(name: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/t2i/templates/${encodePathSegment(name)}`,
      { method: 'DELETE' },
      options,
    );
  }
}
