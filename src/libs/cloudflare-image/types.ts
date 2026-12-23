export const CLOUDFLARE_IMAGE_LARGE_CHANNEL_TYPES = [
  'huggingface',
  'telegram',
  'cfr2',
  's3',
  'discord',
] as const;

export type CloudflareImageLargeFileChannelType =
  (typeof CLOUDFLARE_IMAGE_LARGE_CHANNEL_TYPES)[number];

const LARGE_CHANNEL_TYPE_SET = new Set<string>(CLOUDFLARE_IMAGE_LARGE_CHANNEL_TYPES);

export function isCloudflareImageLargeFileChannelType(
  value: string,
): value is CloudflareImageLargeFileChannelType {
  return LARGE_CHANNEL_TYPE_SET.has(value);
}

export type CloudflareImageUploadConfig = {
  /** 默认上传目录，相对图床根目录 */
  uploadFolder?: string;
  /** 普通文件上传渠道名称列表，上传时随机选择一个 */
  smallChannelNames?: string[];
  /** 大文件上传渠道名称 */
  largeChannelName?: string;
  /** 大文件上传渠道类型；留空时回退普通上传 */
  largeChannelType?: CloudflareImageLargeFileChannelType | '';
  /** HuggingFace/分片上传并发线程数，默认 3，最大 32 */
  uploadThread?: number;
};

export type CloudflareImageClientOptions = {
  /** CloudFlare ImgBed 站点地址，例如 `https://img.example.com` */
  baseUrl: string;
  /** API Token，通过 `Authorization: Bearer` 发送；公开读取/随机接口可不传 */
  apiToken?: string;
  /** WebDAV 用户名 */
  webdavUsername?: string;
  /** WebDAV 密码 */
  webdavPassword?: string;
  /** 上传默认配置 */
  upload?: CloudflareImageUploadConfig;
  /** 单次请求默认超时，默认 30 秒 */
  timeoutMs?: number;
};

export type CloudflareImageRequestOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
};

export type CloudflareImageConnectionResult =
  | { connected: true; latencyMs: number }
  | { connected: false; latencyMs: number; error: string };

export type CloudflareImageUploadInput = Blob | Uint8Array | ArrayBuffer;

export type CloudflareImageWebDavOptions = {
  username?: string;
  password?: string;
};
