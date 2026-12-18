import type { AstrBotMessagePart } from './models.js';

export type AstrBotClientOptions = {
  /** AstrBot 服务地址，例如 `http://localhost:6185` */
  baseUrl: string;
  /** AstrBot OpenAPI v1 开发者 API Key，通过 `X-API-Key` 请求头发送 */
  apiKey: string;
  /** 单次请求默认超时，默认 10 秒 */
  timeoutMs?: number;
};

export type AstrBotRequestOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
};

export type AstrBotEnvelope<T = unknown> = {
  status: 'ok';
  message?: string;
  data: T;
};

export type AstrBotConnectionResult =
  | { connected: true; latencyMs: number }
  | { connected: false; latencyMs: number; error: string };

export type AstrBotImMessage = string | AstrBotMessagePart[];

export type AstrBotFileUploadInput = Blob | Uint8Array | ArrayBuffer;

export type AstrBotMultipartFile = AstrBotFileUploadInput;

export type AstrBotMultipartPrimitive = string | number | boolean;

export type AstrBotMultipartValue =
  | AstrBotMultipartPrimitive
  | AstrBotMultipartFile
  | Array<AstrBotMultipartPrimitive | AstrBotMultipartFile>;

export type AstrBotMultipartFields = Record<string, AstrBotMultipartValue>;

export type AstrBotFileUploadOptions = AstrBotRequestOptions & {
  /** 上传文件名；传入 `File` 时默认使用 `File.name`，其他情况默认 `file` */
  filename?: string;
  /** 覆盖上传 MIME 类型；Blob 默认使用自身 `type` */
  contentType?: string;
};

export type AstrBotAttachment = {
  attachment_id: string;
  filename?: string;
  type?: string;
  stored_filename?: string;
  mime_type?: string;
  [key: string]: unknown;
};
