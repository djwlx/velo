import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';

import type {
  CloudflareImageHuggingFaceUploadAction,
  CloudflareImagePutOptions,
  CloudflareImagePutResult,
  CloudflareImageUploadResult,
  CloudflareImageUploadResponse,
} from './models.js';
import { toBlob } from './request.js';
import type { UploadAPI } from './upload.js';
import type {
  CloudflareImageLargeFileChannelType,
  CloudflareImageRequestOptions,
  CloudflareImageUploadConfig,
  CloudflareImageUploadInput,
} from './types.js';

const HF_DIRECT_THRESHOLD = 20 * 1024 * 1024;
const HF_SAMPLE_SIZE = 512;
const CHUNK_SIZE = 5 * 1024 * 1024;
const DEFAULT_UPLOAD_THREAD = 3;
const MAX_UPLOAD_THREAD = 32;
const RETRY_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1_000;

type InputMeta = {
  size: number;
  fileName: string;
  fileType: string;
};

function normalizeUploadThread(value?: number): number {
  if (value === undefined || !Number.isFinite(value)) return DEFAULT_UPLOAD_THREAD;
  return Math.min(Math.max(Math.trunc(value), 1), MAX_UPLOAD_THREAD);
}

function normalizeUploadFolder(value?: string): string | undefined {
  const trimmed = value?.trim().replace(/^\/+/, '').replace(/\/+$/, '');
  return trimmed ? trimmed : undefined;
}

function resolveInputMeta(
  file: CloudflareImageUploadInput,
  options: CloudflareImagePutOptions,
): InputMeta {
  const size = file instanceof Blob ? file.size : file.byteLength;
  const defaultName =
    typeof File !== 'undefined' && file instanceof File && file.name ? file.name : 'file';
  const fileName = options.filename?.trim() || defaultName;
  const contentType = options.contentType ?? (file instanceof Blob ? file.type : '');
  return { size, fileName, fileType: contentType || 'application/octet-stream' };
}

function sliceInput(file: CloudflareImageUploadInput, start: number, end: number): Blob {
  if (file instanceof Blob) return file.slice(start, end);
  if (file instanceof Uint8Array) return new Blob([new Uint8Array(file.subarray(start, end))]);
  return new Blob([file.slice(start, end)]);
}

function parseUploadResult(response: CloudflareImageUploadResponse): CloudflareImageUploadResult {
  const result = Array.isArray(response) ? response[0] : response;
  if (!result?.src) throw new Error('Cloudflare Image upload returned no src');
  return result;
}

function toFilePath(src: string): string {
  if (src.startsWith('/file/')) return src.slice('/file/'.length);
  return src.replace(/^\/+/, '');
}

function isChunkedChannelType(
  type: CloudflareImageLargeFileChannelType | '',
): type is 'telegram' | 'cfr2' | 's3' | 'discord' {
  return type === 'telegram' || type === 'cfr2' || type === 's3' || type === 'discord';
}

function pickRandomChannelName(names: string[]): string {
  const normalized = names.map((name) => name.trim()).filter(Boolean);
  if (normalized.length === 0) return '';
  const index = Math.floor(Math.random() * normalized.length);
  return normalized[index] ?? '';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry<T>(task: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < RETRY_ATTEMPTS; attempt++) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (attempt >= RETRY_ATTEMPTS - 1) break;
      if (error instanceof Error && error.name === 'AbortError') break;
      await sleep(RETRY_DELAY_MS * (attempt + 1));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function runConcurrent<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      await worker(items[index]);
    }
  });
  await Promise.all(runners);
}

async function sha256Hex(file: CloudflareImageUploadInput): Promise<string> {
  const hash = createHash('sha256');
  if (file instanceof Blob) {
    const reader = file.stream().getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) hash.update(value);
    }
  } else if (file instanceof Uint8Array) {
    hash.update(file);
  } else {
    hash.update(new Uint8Array(file));
  }
  return hash.digest('hex');
}

async function readFileSample(
  file: CloudflareImageUploadInput,
  size: number,
): Promise<string> {
  const length = Math.min(size, HF_SAMPLE_SIZE);
  let bytes: Uint8Array;
  if (file instanceof Blob) {
    bytes = new Uint8Array(await file.slice(0, length).arrayBuffer());
  } else if (file instanceof Uint8Array) {
    bytes = file.subarray(0, length);
  } else {
    bytes = new Uint8Array(file.slice(0, length));
  }
  return Buffer.from(bytes).toString('base64');
}

function toRequestOptions(options: CloudflareImageRequestOptions): CloudflareImageRequestOptions {
  return {
    ...(options.signal ? { signal: options.signal } : {}),
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
  };
}

/**
 * 高层上传器，行为对齐 OpenList 的 Cloudflare ImgBed 驱动：
 * 小于 20MB 使用普通上传；大文件按配置选择 HuggingFace 直传或分片上传。
 */
export class UploaderAPI {
  constructor(
    private readonly uploadApi: UploadAPI,
    private readonly defaults: CloudflareImageUploadConfig = {},
  ) {}

  async put(
    file: CloudflareImageUploadInput,
    options: CloudflareImagePutOptions = {},
  ): Promise<CloudflareImagePutResult> {
    const meta = resolveInputMeta(file, options);
    const folder = normalizeUploadFolder(options.uploadFolder ?? this.defaults.uploadFolder);
    const uploadThread = normalizeUploadThread(
      options.uploadThread ?? this.defaults.uploadThread,
    );
    const largeChannelType =
      options.largeChannelType ?? this.defaults.largeChannelType ?? '';
    const smallChannelNames =
      options.smallChannelNames ?? this.defaults.smallChannelNames ?? [];
    const largeChannelName =
      options.largeChannelName ?? this.defaults.largeChannelName ?? '';

    if (meta.size < HF_DIRECT_THRESHOLD) {
      return this.standardUpload(
        file,
        meta,
        pickRandomChannelName(smallChannelNames),
        folder,
        options,
      );
    }
    if (largeChannelType === 'huggingface') {
      return this.huggingFaceUpload(
        file,
        meta,
        largeChannelName,
        folder,
        uploadThread,
        options,
      );
    }
    if (isChunkedChannelType(largeChannelType)) {
      return this.chunkedUpload(
        file,
        meta,
        largeChannelName,
        largeChannelType,
        folder,
        uploadThread,
        options,
      );
    }
    return this.standardUpload(file, meta, largeChannelName, folder, options);
  }

  private async standardUpload(
    file: CloudflareImageUploadInput,
    meta: InputMeta,
    channelName: string,
    folder: string | undefined,
    options: CloudflareImagePutOptions,
  ): Promise<CloudflareImagePutResult> {
    if (!channelName) throw new Error('Cloudflare Image channel name not configured');
    const response = await this.uploadApi.upload(file, {
      filename: meta.fileName,
      ...(options.contentType ? { contentType: options.contentType } : {}),
      channelName,
      uploadFolder: folder,
      returnFormat: 'default',
      responseFormat: 'array',
      autoRetry: true,
      authCode: options.authCode,
      expire: options.expire,
      ...toRequestOptions(options),
    });
    const parsed = parseUploadResult(response);
    return {
      src: parsed.src,
      path: toFilePath(parsed.src),
      ...(parsed.publicUrl ? { publicUrl: parsed.publicUrl } : {}),
      ...(parsed.expiresAt !== undefined ? { expiresAt: parsed.expiresAt } : {}),
      size: meta.size,
      mode: 'standard',
    };
  }

  private async chunkedUpload(
    file: CloudflareImageUploadInput,
    meta: InputMeta,
    channelName: string,
    channelType: 'telegram' | 'cfr2' | 's3' | 'discord',
    folder: string | undefined,
    uploadThread: number,
    options: CloudflareImagePutOptions,
  ): Promise<CloudflareImagePutResult> {
    if (!channelName) {
      throw new Error('Cloudflare Image large channel name not configured for chunked upload');
    }
    const totalChunks = Math.max(1, Math.ceil(meta.size / CHUNK_SIZE));
    const init = await this.uploadApi.initChunkedUpload(
      {
        originalFileName: meta.fileName,
        originalFileType: meta.fileType,
        totalChunks,
      },
      {
        uploadChannel: channelType,
        channelName,
        authCode: options.authCode,
        expire: options.expire,
        ...toRequestOptions(options),
      },
    );
    if (!init.success || !init.uploadId) {
      throw new Error('Cloudflare Image chunked upload init returned no uploadId');
    }

    const chunkIndexes = Array.from({ length: totalChunks }, (_, index) => index);
    await runConcurrent(chunkIndexes, uploadThread, async (chunkIndex) => {
      const offset = chunkIndex * CHUNK_SIZE;
      const size = Math.min(CHUNK_SIZE, meta.size - offset);
      await withRetry(() =>
        this.uploadApi.uploadChunk(
          {
            file: sliceInput(file, offset, offset + size),
            uploadId: init.uploadId,
            chunkIndex,
            totalChunks,
            originalFileName: meta.fileName,
            originalFileType: meta.fileType,
          },
          {
            uploadChannel: channelType,
            channelName,
            authCode: options.authCode,
            filename: meta.fileName,
            contentType: meta.fileType,
            ...toRequestOptions(options),
          },
        ),
      );
    });

    const mergeResponse = await this.uploadApi.mergeChunks(
      {
        uploadId: init.uploadId,
        totalChunks,
        originalFileName: meta.fileName,
        originalFileType: meta.fileType,
      },
      {
        uploadChannel: channelType,
        channelName,
        authCode: options.authCode,
        expire: options.expire,
        returnFormat: 'default',
        responseFormat: 'array',
        uploadFolder: folder,
        ...toRequestOptions(options),
      },
    );
    const parsed = parseUploadResult(mergeResponse);
    return {
      src: parsed.src,
      path: toFilePath(parsed.src),
      ...(parsed.publicUrl ? { publicUrl: parsed.publicUrl } : {}),
      ...(parsed.expiresAt !== undefined ? { expiresAt: parsed.expiresAt } : {}),
      size: meta.size,
      mode: 'chunked',
    };
  }

  private async huggingFaceUpload(
    file: CloudflareImageUploadInput,
    meta: InputMeta,
    channelName: string,
    folder: string | undefined,
    uploadThread: number,
    options: CloudflareImagePutOptions,
  ): Promise<CloudflareImagePutResult> {
    if (!channelName) {
      throw new Error('Cloudflare Image large channel name not configured for HuggingFace upload');
    }
    const sha256 = await sha256Hex(file);
    const fileSample = await readFileSample(file, meta.size);
    const auth = await this.uploadApi.getHuggingFaceUploadUrl(
      {
        fileName: meta.fileName,
        fileType: meta.fileType,
        fileSize: meta.size,
        sha256,
        fileSample,
        channelName,
        ...(options.uploadNameType ? { uploadNameType: options.uploadNameType } : {}),
        ...(folder ? { uploadFolder: folder } : {}),
      },
      {
        expire: options.expire,
        ...toRequestOptions(options),
      },
    );

    if (!auth.alreadyExists && auth.needsLfs) {
      const action = auth.uploadAction;
      if (!action) throw new Error('Cloudflare Image HuggingFace upload action is missing');
      await this.uploadHuggingFaceFile(
        file,
        meta,
        action,
        auth.oid || sha256,
        uploadThread,
        options,
      );
    }

    const commit = await this.uploadApi.commitHuggingFaceUpload(
      {
        fullId: auth.fullId,
        filePath: auth.filePath,
        sha256: auth.oid || sha256,
        fileSize: meta.size,
        fileName: meta.fileName,
        fileType: meta.fileType,
        channelName: auth.channelName || channelName,
      },
      {
        expire: options.expire,
        ...toRequestOptions(options),
      },
    );
    if (!commit.success) throw new Error('Cloudflare Image HuggingFace commit failed');
    return {
      src: commit.src,
      path: toFilePath(commit.src),
      ...(commit.publicUrl ? { publicUrl: commit.publicUrl } : {}),
      size: meta.size,
      mode: 'huggingface',
    };
  }

  private async uploadHuggingFaceFile(
    file: CloudflareImageUploadInput,
    meta: InputMeta,
    action: CloudflareImageHuggingFaceUploadAction,
    oid: string,
    uploadThread: number,
    options: CloudflareImagePutOptions,
  ): Promise<void> {
    const headers = action.header ?? {};
    const chunkSizeValue: string | undefined = headers['chunk_size'];
    if (chunkSizeValue === undefined) {
      const response = await withRetry(async () => {
        const res = await fetch(action.href, {
          method: 'PUT',
          headers,
          body: toBlob(file, options.contentType),
          ...(options.signal ? { signal: options.signal } : {}),
        });
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          throw new Error(
            `HuggingFace direct upload failed (HTTP ${res.status})${text ? `: ${text}` : ''}`,
          );
        }
        return res;
      });
      await response.body?.cancel();
      return;
    }

    const parsedChunkSize = Number.parseInt(chunkSizeValue, 10);
    const chunkSize =
      Number.isFinite(parsedChunkSize) && parsedChunkSize > 0
        ? parsedChunkSize
        : 20 * 1024 * 1024;
    const partUrls = new Map<number, string>();
    for (const [key, url] of Object.entries(headers)) {
      if (key === 'chunk_size' || !/^\d+$/.test(key)) continue;
      const partNumber = Number.parseInt(key, 10);
      if (Number.isInteger(partNumber) && partNumber >= 1) partUrls.set(partNumber, url);
    }
    const partNumbers = [...partUrls.keys()].sort((a, b) => a - b);
    const parts: Array<{ partNumber: number; etag: string }> = [];
    await runConcurrent(partNumbers, uploadThread, async (partNumber) => {
      const url = partUrls.get(partNumber);
      if (!url) return;
      const offset = (partNumber - 1) * chunkSize;
      const size = Math.min(chunkSize, Math.max(0, meta.size - offset));
      const response = await withRetry(async () => {
        const res = await fetch(url, {
          method: 'PUT',
          body: sliceInput(file, offset, offset + size),
          ...(options.signal ? { signal: options.signal } : {}),
        });
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          throw new Error(
            `HuggingFace part ${partNumber} upload failed (HTTP ${res.status})${text ? `: ${text}` : ''}`,
          );
        }
        return res;
      });
      parts.push({
        partNumber,
        etag: response.headers.get('etag') ?? '',
      });
      await response.body?.cancel();
    });
    parts.sort((a, b) => a.partNumber - b.partNumber);

    await withRetry(async () => {
      const res = await fetch(action.href, {
        method: 'POST',
        headers: { 'Content-Type': 'application/vnd.git-lfs+json' },
        body: JSON.stringify({ oid, parts }),
        ...(options.signal ? { signal: options.signal } : {}),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(
          `HuggingFace multipart merge failed (HTTP ${res.status})${text ? `: ${text}` : ''}`,
        );
      }
      await res.body?.cancel();
    });
  }
}
