import type { HttpClient } from './http.js';
import type { AstrBotChatUploadInitRequest, AstrBotChatUploadSessionRequest } from './models.js';
import { encodePathSegment, toFormData, withQuery } from './request.js';
import type {
  AstrBotAttachment,
  AstrBotFileUploadInput,
  AstrBotFileUploadOptions,
  AstrBotMultipartFile,
  AstrBotRequestOptions,
} from './types.js';

function toUploadBlob(file: AstrBotFileUploadInput, contentType?: string): Blob {
  if (file instanceof Blob) {
    if (contentType && contentType !== file.type) {
      return new Blob([file], { type: contentType });
    }
    return file;
  }
  const bytes = file instanceof Uint8Array ? new Uint8Array(file) : file;
  return new Blob([bytes], contentType ? { type: contentType } : {});
}

function buildUploadForm(
  file: AstrBotFileUploadInput,
  options: AstrBotFileUploadOptions,
): FormData {
  const defaultFilename = typeof File !== 'undefined' && file instanceof File ? file.name : 'file';
  const blob = toUploadBlob(file, options.contentType);
  const form = new FormData();
  form.append('file', blob, options.filename ?? defaultFilename);
  return form;
}

/** 文件附件上传相关接口。 */
export class FilesAPI {
  constructor(private readonly http: HttpClient) {}

  private uploadTo(
    path: string,
    file: AstrBotFileUploadInput,
    options: AstrBotFileUploadOptions = {},
  ): Promise<AstrBotAttachment> {
    const { filename, contentType, ...requestOptions } = options;
    return this.http.request<AstrBotAttachment>(
      path,
      {
        method: 'POST',
        body: buildUploadForm(file, {
          ...(filename !== undefined ? { filename } : {}),
          ...(contentType !== undefined ? { contentType } : {}),
        }),
      },
      requestOptions,
    );
  }

  /** 上传文件并返回附件信息。需要 `file` scope。 */
  upload(
    file: AstrBotFileUploadInput,
    options: AstrBotFileUploadOptions = {},
  ): Promise<AstrBotAttachment> {
    return this.uploadTo('/api/v1/files', file, options);
  }

  /** Open API 兼容上传接口，返回附件信息。需要 `file` scope。 */
  uploadOpenApiFile(
    file: AstrBotFileUploadInput,
    options: AstrBotFileUploadOptions = {},
  ): Promise<AstrBotAttachment> {
    return this.uploadTo('/api/v1/file', file, options);
  }

  /** 初始化分块上传。需要 `file` scope。 */
  initFileUpload<T = unknown>(
    body: AstrBotChatUploadInitRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/files/upload/init',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** 上传文件分块。需要 `file` scope。 */
  uploadFileChunk<T = unknown>(
    fields: {
      upload_id: string;
      chunk_index: number;
      chunk: AstrBotMultipartFile;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/files/upload/chunk',
      { method: 'POST', body: toFormData(fields) },
      options,
    );
  }

  /** 完成分块上传。需要 `file` scope。 */
  completeFileUpload<T = unknown>(
    body: AstrBotChatUploadSessionRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/files/upload/complete',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** 中止分块上传。需要 `file` scope。 */
  abortFileUpload<T = unknown>(
    body: AstrBotChatUploadSessionRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/files/upload/abort',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** 查询分块上传状态。需要 `file` scope。 */
  statusFileUpload<T = unknown>(
    body: AstrBotChatUploadSessionRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/files/upload/status',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** 按存储文件名下载文件。需要 `file` scope。 */
  getFileByName(filename: string, options: AstrBotRequestOptions = {}): Promise<Blob> {
    return this.http.requestBlob(
      withQuery('/api/v1/files/content', { filename }),
      { method: 'GET' },
      options,
    );
  }

  /** 获取附件元数据。需要 `file` scope。 */
  getAttachment<T = unknown>(
    attachmentId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/files/${encodePathSegment(attachmentId)}`,
      { method: 'GET' },
      options,
    );
  }

  /** 删除附件。需要 `file` scope。 */
  deleteAttachment<T = unknown>(
    attachmentId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/files/${encodePathSegment(attachmentId)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** 下载附件内容。需要 `file` scope。 */
  downloadAttachment(attachmentId: string, options: AstrBotRequestOptions = {}): Promise<Blob> {
    return this.http.requestBlob(
      `/api/v1/files/${encodePathSegment(attachmentId)}/content`,
      { method: 'GET' },
      options,
    );
  }

  /** 通过 Open API 兼容接口按附件 ID 下载文件。需要 `file` scope。 */
  downloadOpenApiFile(attachmentId: string, options: AstrBotRequestOptions = {}): Promise<Blob> {
    return this.http.requestBlob(
      withQuery('/api/v1/file', { attachment_id: attachmentId }),
      { method: 'GET' },
      options,
    );
  }
}
