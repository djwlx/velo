import type { HttpClient } from './http.js';
import type {
  AstrBotNeoCandidateActionRequest,
  AstrBotNeoReleaseActionRequest,
  AstrBotSkillPatchRequest,
} from './models.js';
import { encodePathSegment, toFormData, withQuery } from './request.js';
import type { AstrBotMultipartFile, AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Skills 接口。 */
export class SkillsAPI {
  constructor(private readonly http: HttpClient) {}

  /** List skills */
  listSkills<T = unknown>(
    params: {
      enabled?: boolean;
      source?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(withQuery('/api/v1/skills', params), { method: 'GET' }, options);
  }

  /** Upload or import a skill archive */
  uploadSkill<T = unknown>(
    body: {
      file: AstrBotMultipartFile;
      overwrite?: boolean;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/skills',
      { method: 'POST', body: toFormData(body) },
      options,
    );
  }

  /** Upload multiple skill archives */
  uploadSkillsBatch<T = unknown>(
    body: {
      files: AstrBotMultipartFile[];
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/skills/batch',
      { method: 'POST', body: toFormData(body) },
      options,
    );
  }

  /** Update skill metadata or enabled state by body name */
  updateSkillByName<T = unknown>(
    body: {
      skill_name: string;
      enabled?: boolean;
      active?: boolean;
      resource_key?: string;
      [key: string]: unknown;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/skills/by-name',
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a skill by query name */
  deleteSkillByName<T = unknown>(
    params: {
      skill_name: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/skills/by-name', params),
      { method: 'DELETE' },
      options,
    );
  }

  /** Download a skill archive by query name */
  downloadSkillByName(
    params: {
      skill_name: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<Blob> {
    return this.http.requestBlob(
      withQuery('/api/v1/skills/archive', params),
      { method: 'GET' },
      options,
    );
  }

  /** List files in a skill by query name */
  listSkillFilesByName<T = unknown>(
    params: {
      skill_name: string;
      path?: string;
      resource_key?: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/skills/files', params),
      { method: 'GET' },
      options,
    );
  }

  /** Get skill file content by query name and path */
  getSkillFileByName(
    params: {
      skill_name: string;
      path: string;
      resource_key?: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<string> {
    return this.http.requestText(
      withQuery('/api/v1/skills/file', params),
      { method: 'GET' },
      options,
    );
  }

  /** Update skill file content by body name and path */
  updateSkillFileByName<T = unknown>(
    body: {
      skill_name: string;
      path: string;
      content: string;
      resource_key?: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/skills/file',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Update skill metadata or enabled state */
  updateSkill<T = unknown>(
    skillName: string,
    body: AstrBotSkillPatchRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/skills/${encodePathSegment(skillName)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a skill */
  deleteSkill<T = unknown>(skillName: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/skills/${encodePathSegment(skillName)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** Download a skill archive */
  downloadSkill(skillName: string, options: AstrBotRequestOptions = {}): Promise<Blob> {
    return this.http.requestBlob(
      `/api/v1/skills/${encodePathSegment(skillName)}/archive`,
      { method: 'GET' },
      options,
    );
  }

  /** List files in a skill */
  listSkillFiles<T = unknown>(
    skillName: string,
    params: {
      path?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/skills/${encodePathSegment(skillName)}/files`, params),
      { method: 'GET' },
      options,
    );
  }

  /** Get skill file content */
  getSkillFile(
    skillName: string,
    filePath: string,
    options: AstrBotRequestOptions = {},
  ): Promise<string> {
    return this.http.requestText(
      `/api/v1/skills/${encodePathSegment(skillName)}/files/${encodePathSegment(filePath)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Update skill file content */
  updateSkillFile<T = unknown>(
    skillName: string,
    filePath: string,
    body: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/skills/${encodePathSegment(skillName)}/files/${encodePathSegment(filePath)}`,
      { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: body },
      options,
    );
  }

  /** List Shipyard Neo skill candidates */
  listNeoSkillCandidates<T = unknown>(
    params: {
      skill_key?: string;
      status?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/skills/neo/candidates', params),
      { method: 'GET' },
      options,
    );
  }

  /** List Shipyard Neo skill releases */
  listNeoSkillReleases<T = unknown>(
    params: {
      skill_key?: string;
      stage?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/skills/neo/releases', params),
      { method: 'GET' },
      options,
    );
  }

  /** Get a Shipyard Neo skill payload */
  getNeoSkillPayload<T = unknown>(
    params: {
      payload_ref: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/skills/neo/payload', params),
      { method: 'GET' },
      options,
    );
  }

  /** Evaluate a Shipyard Neo skill candidate */
  evaluateNeoSkillCandidate<T = unknown>(
    body: AstrBotNeoCandidateActionRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/skills/neo/evaluate',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Promote a Shipyard Neo skill candidate */
  promoteNeoSkillCandidate<T = unknown>(
    body: AstrBotNeoCandidateActionRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/skills/neo/promote',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Roll back a Shipyard Neo skill release */
  rollbackNeoSkillRelease<T = unknown>(
    body: AstrBotNeoReleaseActionRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/skills/neo/rollback',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Sync a Shipyard Neo skill release */
  syncNeoSkillRelease<T = unknown>(
    body: AstrBotNeoReleaseActionRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/skills/neo/sync',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a Shipyard Neo skill candidate */
  deleteNeoSkillCandidate<T = unknown>(
    body: AstrBotNeoCandidateActionRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/skills/neo/candidates/delete',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a Shipyard Neo skill release */
  deleteNeoSkillRelease<T = unknown>(
    body: AstrBotNeoReleaseActionRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/skills/neo/releases/delete',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }
}
