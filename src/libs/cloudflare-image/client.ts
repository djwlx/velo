import { ChannelsAPI } from './channels.js';
import { DeleteAPI } from './delete.js';
import { FilesAPI } from './files.js';
import { HttpClient } from './http.js';
import { ListAPI } from './list.js';
import { MoveAPI } from './move.js';
import { RandomAPI } from './random.js';
import { TokensAPI } from './tokens.js';
import { UploadAPI } from './upload.js';
import { UploaderAPI } from './uploader.js';
import { WebDavAPI } from './webdav.js';
import type {
  CloudflareImageClientOptions,
  CloudflareImageConnectionResult,
  CloudflareImageRequestOptions,
} from './types.js';

/**
 * CloudFlare ImgBed SDK 主客户端。
 *
 * 统一处理 API Token / WebDAV 鉴权、超时和错误，按接口域拆分 API。
 */
export class CloudflareImageClient {
  readonly baseUrl: string;
  readonly upload: UploadAPI;
  readonly uploader: UploaderAPI;
  readonly files: FilesAPI;
  readonly delete: DeleteAPI;
  readonly move: MoveAPI;
  readonly list: ListAPI;
  readonly random: RandomAPI;
  readonly tokens: TokensAPI;
  readonly channels: ChannelsAPI;
  readonly webdav: WebDavAPI;
  private readonly http: HttpClient;

  constructor(options: CloudflareImageClientOptions) {
    this.http = new HttpClient(options);
    this.baseUrl = this.http.baseUrl;
    this.upload = new UploadAPI(this.http);
    this.uploader = new UploaderAPI(this.upload, options.upload ?? {});
    this.files = new FilesAPI(this.http);
    this.delete = new DeleteAPI(this.http);
    this.move = new MoveAPI(this.http);
    this.list = new ListAPI(this.http);
    this.random = new RandomAPI(this.http);
    this.tokens = new TokensAPI(this.http);
    this.channels = new ChannelsAPI(this.http);
    this.webdav = new WebDavAPI(this.http, {
      username: options.webdavUsername,
      password: options.webdavPassword,
    });
  }

  /** 直接调用暂未封装的 ImgBed 路径。 */
  request<T>(
    path: string,
    init: RequestInit = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(path, init, options);
  }

  requestText(
    path: string,
    init: RequestInit = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<string> {
    return this.http.requestText(path, init, options);
  }

  requestBlob(
    path: string,
    init: RequestInit = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<Blob> {
    return this.http.requestBlob(path, init, options);
  }

  /** 调用返回原始 `Response`（如文件流、WebDAV）的路径。 */
  requestRaw(
    path: string,
    init: RequestInit = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<Response> {
    return this.http.requestRaw(path, init, options);
  }

  async testConnection(signal?: AbortSignal): Promise<CloudflareImageConnectionResult> {
    const startedAt = Date.now();
    try {
      await this.list.list({ start: 0, count: 1 }, signal ? { signal } : {});
      return { connected: true, latencyMs: Date.now() - startedAt };
    } catch (error) {
      return {
        connected: false,
        latencyMs: Date.now() - startedAt,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
