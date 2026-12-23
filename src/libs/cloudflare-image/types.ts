export type CloudflareImageClientOptions = {
  /** CloudFlare ImgBed 站点地址，例如 `https://img.example.com` */
  baseUrl: string;
  /** API Token，通过 `Authorization: Bearer` 发送；公开读取/随机接口可不传 */
  apiToken?: string;
  /** WebDAV 用户名 */
  webdavUsername?: string;
  /** WebDAV 密码 */
  webdavPassword?: string;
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
