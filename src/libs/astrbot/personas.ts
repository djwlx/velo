import type { HttpClient } from './http.js';
import type {
  AstrBotPersonaFolderRequest,
  AstrBotPersonaMoveRequest,
  AstrBotPersonaRequest,
  AstrBotReorderRequest,
} from './models.js';
import { encodePathSegment, withQuery } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Personas 接口。 */
export class PersonasAPI {
  constructor(private readonly http: HttpClient) {}

  /** Get persona folder tree */
  getPersonaTree<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/personas/tree', { method: 'GET' }, options);
  }

  /** List personas */
  listPersonas<T = unknown>(
    params: {
      folder_id?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(withQuery('/api/v1/personas', params), { method: 'GET' }, options);
  }

  /** Create a persona */
  createPersona<T = unknown>(
    body: AstrBotPersonaRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/personas',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get a persona by query ID */
  getPersonaById<T = unknown>(
    params: {
      persona_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/personas/by-id', params),
      { method: 'GET' },
      options,
    );
  }

  /** Update a persona by body ID */
  updatePersonaById<T = unknown>(
    body: {
      persona_id: string;
      [key: string]: unknown;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/personas/by-id',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a persona by query ID */
  deletePersonaById<T = unknown>(
    params: {
      persona_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/personas/by-id', params),
      { method: 'DELETE' },
      options,
    );
  }

  /** Get a persona */
  getPersona<T = unknown>(personaId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/personas/${encodePathSegment(personaId)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Update a persona */
  updatePersona<T = unknown>(
    personaId: string,
    body: AstrBotPersonaRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/personas/${encodePathSegment(personaId)}`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a persona */
  deletePersona<T = unknown>(personaId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/personas/${encodePathSegment(personaId)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** List persona folders */
  listPersonaFolders<T = unknown>(
    params: {
      parent_id?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/persona-folders', params),
      { method: 'GET' },
      options,
    );
  }

  /** Create a persona folder */
  createPersonaFolder<T = unknown>(
    body: AstrBotPersonaFolderRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/persona-folders',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Update a persona folder */
  updatePersonaFolder<T = unknown>(
    folderId: string,
    body: AstrBotPersonaFolderRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/persona-folders/${encodePathSegment(folderId)}`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a persona folder */
  deletePersonaFolder<T = unknown>(
    folderId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/persona-folders/${encodePathSegment(folderId)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** Move a persona or folder */
  movePersonaItem<T = unknown>(
    body: AstrBotPersonaMoveRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/personas/move',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Reorder personas or folders */
  reorderPersonaItems<T = unknown>(
    body: AstrBotReorderRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/personas/reorder',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }
}
