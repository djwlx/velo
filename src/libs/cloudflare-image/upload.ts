import type { HttpClient } from './http.js';
import { appendFormFile, appendFormValue, withQuery } from './request.js';
import type {
  CloudflareImageChunkInitQuery,
  CloudflareImageChunkInitRequest,
  CloudflareImageChunkInitResponse,
  CloudflareImageChunkMergeQuery,
  CloudflareImageChunkMergeRequest,
  CloudflareImageChunkUploadFields,
  CloudflareImageChunkUploadQuery,
  CloudflareImageChunkUploadResponse,
  CloudflareImageChunkCleanupRequest,
  CloudflareImageHuggingFaceCommitRequest,
  CloudflareImageHuggingFaceCommitResponse,
  CloudflareImageHuggingFaceUploadUrlRequest,
  CloudflareImageHuggingFaceUploadUrlResponse,
  CloudflareImageSuccessResponse,
  CloudflareImageUploadOptions,
  CloudflareImageUploadResponse,
} from './models.js';
import type {
  CloudflareImageRequestOptions,
  CloudflareImageUploadInput,
} from './types.js';

function toRequestOptions(
  options: CloudflareImageRequestOptions,
): CloudflareImageRequestOptions {
  return {
    ...(options.signal ? { signal: options.signal } : {}),
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
  };
}

function toUploadBlobForm(
  file: CloudflareImageUploadInput,
  fields: Record<string, string | number | boolean>,
  options: { filename?: string; contentType?: string } = {},
): FormData {
  const form = new FormData();
  appendFormFile(form, 'file', file, options);
  for (const [key, value] of Object.entries(fields)) appendFormValue(form, key, value);
  return form;
}

/** 上传 API：普通上传、分块上传和 HuggingFace 大文件直传。 */
export class UploadAPI {
  constructor(private readonly http: HttpClient) {}

  upload(
    file: CloudflareImageUploadInput,
    options: CloudflareImageUploadOptions = {},
  ): Promise<CloudflareImageUploadResponse> {
    const { filename, contentType, signal, timeoutMs, ...query } = options;
    const form = new FormData();
    appendFormFile(form, 'file', file, { filename, contentType });
    return this.http.request(
      withQuery('/upload', query),
      { method: 'POST', body: form },
      toRequestOptions({ signal, timeoutMs }),
    );
  }

  initChunkedUpload(
    body: CloudflareImageChunkInitRequest,
    options: CloudflareImageChunkInitQuery & CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageChunkInitResponse> {
    const { authCode, uploadChannel, channelName, expire, signal, timeoutMs } = options;
    const form = new FormData();
    appendFormValue(form, 'originalFileName', body.originalFileName);
    appendFormValue(form, 'originalFileType', body.originalFileType);
    appendFormValue(form, 'totalChunks', body.totalChunks);
    return this.http.request(
      withQuery('/upload', {
        authCode,
        initChunked: true,
        expire,
        uploadChannel,
        channelName,
      }),
      { method: 'POST', body: form },
      toRequestOptions({ signal, timeoutMs }),
    );
  }

  uploadChunk(
    fields: CloudflareImageChunkUploadFields,
    options: CloudflareImageChunkUploadQuery &
      CloudflareImageRequestOptions & { filename?: string; contentType?: string } = {},
  ): Promise<CloudflareImageChunkUploadResponse> {
    const { authCode, uploadChannel, channelName, filename, contentType, signal, timeoutMs } =
      options;
    const form = toUploadBlobForm(
      fields.file,
      {
        uploadId: fields.uploadId,
        chunkIndex: fields.chunkIndex,
        totalChunks: fields.totalChunks,
        originalFileName: fields.originalFileName,
        originalFileType: fields.originalFileType,
      },
      { filename, contentType },
    );
    return this.http.request(
      withQuery('/upload', {
        authCode,
        chunked: true,
        uploadChannel,
        channelName,
      }),
      { method: 'POST', body: form },
      toRequestOptions({ signal, timeoutMs }),
    );
  }

  mergeChunks(
    body: CloudflareImageChunkMergeRequest,
    options: CloudflareImageChunkMergeQuery & CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageUploadResponse> {
    const {
      authCode,
      uploadChannel,
      channelName,
      expire,
      returnFormat,
      responseFormat,
      uploadFolder,
      signal,
      timeoutMs,
    } = options;
    const form = new FormData();
    appendFormValue(form, 'uploadId', body.uploadId);
    appendFormValue(form, 'totalChunks', body.totalChunks);
    appendFormValue(form, 'originalFileName', body.originalFileName);
    appendFormValue(form, 'originalFileType', body.originalFileType);
    return this.http.request(
      withQuery('/upload', {
        authCode,
        chunked: true,
        merge: true,
        expire,
        uploadChannel,
        channelName,
        returnFormat,
        responseFormat,
        uploadFolder,
      }),
      { method: 'POST', body: form },
      toRequestOptions({ signal, timeoutMs }),
    );
  }

  cleanupChunkedUpload(
    input: CloudflareImageChunkCleanupRequest,
    options: CloudflareImageChunkUploadQuery & CloudflareImageRequestOptions = {},
  ): Promise<CloudflareImageSuccessResponse> {
    const { authCode, uploadChannel, channelName, signal, timeoutMs } = options;
    return this.http.request(
      withQuery('/upload', {
        authCode,
        cleanup: true,
        uploadId: input.uploadId,
        totalChunks: input.totalChunks,
        uploadChannel,
        channelName,
      }),
      { method: 'POST' },
      toRequestOptions({ signal, timeoutMs }),
    );
  }

  getHuggingFaceUploadUrl(
    body: CloudflareImageHuggingFaceUploadUrlRequest,
    options: CloudflareImageRequestOptions & { expire?: string } = {},
  ): Promise<CloudflareImageHuggingFaceUploadUrlResponse> {
    const { expire, signal, timeoutMs } = options;
    return this.http.request(
      withQuery('/upload/huggingface/getUploadUrl', { expire }),
      { method: 'POST', body: JSON.stringify(body) },
      toRequestOptions({ signal, timeoutMs }),
    );
  }

  commitHuggingFaceUpload(
    body: CloudflareImageHuggingFaceCommitRequest,
    options: CloudflareImageRequestOptions & { expire?: string } = {},
  ): Promise<CloudflareImageHuggingFaceCommitResponse> {
    const { expire, signal, timeoutMs } = options;
    return this.http.request(
      withQuery('/upload/huggingface/commitUpload', { expire }),
      { method: 'POST', body: JSON.stringify(body) },
      toRequestOptions({ signal, timeoutMs }),
    );
  }
}
