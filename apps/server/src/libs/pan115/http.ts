import type { RequestOptions } from './types.js';

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

export type ClientOptions = {
  /** 115 web Cookie，例如 `UID=...; CID=...; SEID=...` */
  cookie: string;
  /** 可选的自定义 User-Agent，默认使用桌面 Chrome UA */
  userAgent?: string;
};

/**
 * 115 SDK 的共享 HTTP 客户端。
 *
 * 负责统一注入 Accept / User-Agent / Cookie，并处理超时。
 */
export class HttpClient {
  readonly userAgent: string;
  private readonly cookie: string;

  constructor(options: ClientOptions) {
    this.userAgent = options.userAgent?.trim() || DEFAULT_USER_AGENT;
    this.cookie = options.cookie;
  }

  async request(
    input: string,
    init: RequestInit = {},
    options: RequestOptions = {},
  ): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.delete('Cookie');
    headers.set('Accept', options.accept ?? 'application/json');
    headers.set('User-Agent', this.userAgent);
    if (options.withCookie) headers.set('Cookie', this.cookie);

    const signal = options.timeoutMs ? AbortSignal.timeout(options.timeoutMs) : init.signal;
    const response = await fetch(input, {
      ...init,
      headers,
      ...(signal ? { signal } : {}),
    });
    if (!response.ok) throw new Error(`115 request failed: ${response.status}`);
    return response;
  }
}
