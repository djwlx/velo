import type {
  CloudflareImageClientOptions,
  CloudflareImageRequestOptions,
} from './types.js';

const DEFAULT_TIMEOUT_MS = 30_000;

export class CloudflareImageTimeoutError extends Error {
  constructor(cause?: unknown) {
    super(
      'Cloudflare Image request timed out',
      cause === undefined ? undefined : { cause },
    );
    this.name = 'CloudflareImageTimeoutError';
  }
}

export class CloudflareImageRequestError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(
    status: number,
    message: string,
    options: { code?: string; details?: unknown } = {},
  ) {
    super(message);
    this.name = 'CloudflareImageRequestError';
    this.status = status;
    this.code = options.code;
    this.details = options.details;
  }
}

export function normalizeCloudflareImageBaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname || url.username || url.password || url.search || url.hash) {
      return null;
    }
    let pathname = url.pathname.replace(/\/+$/, '');
    if (pathname.endsWith('/api')) pathname = pathname.slice(0, -'/api'.length);
    return `${url.origin}${pathname}`;
  } catch {
    return null;
  }
}

type ParsedError = {
  message?: string;
  code?: string;
  details?: unknown;
};

function parseErrorResponse(text: string): ParsedError {
  const trimmed = text.trim();
  if (!trimmed) return {};
  try {
    const payload: unknown = JSON.parse(trimmed);
    if (!payload || typeof payload !== 'object') {
      return { message: trimmed };
    }
    const record = payload as Record<string, unknown>;
    const code = typeof record.code === 'string' ? record.code : undefined;
    const rawMessage = record.error ?? record.message;
    const message = typeof rawMessage === 'string' && rawMessage ? rawMessage : undefined;
    return { message, code, details: payload };
  } catch {
    return { message: trimmed };
  }
}

function createHttpError(status: number, text: string): CloudflareImageRequestError {
  const parsed = parseErrorResponse(text);
  const suffix = parsed.message ? `: ${parsed.message}` : '';
  return new CloudflareImageRequestError(
    status,
    `Cloudflare Image request failed (HTTP ${status})${suffix}`,
    { code: parsed.code, details: parsed.details },
  );
}

/** CloudFlare ImgBed SDK 的共享 HTTP 客户端，统一处理鉴权、超时和错误响应。 */
export class HttpClient {
  readonly baseUrl: string;
  private readonly apiToken: string;
  private readonly timeoutMs: number;

  constructor(options: CloudflareImageClientOptions) {
    const baseUrl = normalizeCloudflareImageBaseUrl(options.baseUrl);
    if (!baseUrl) throw new Error('Invalid Cloudflare Image base URL');
    this.baseUrl = baseUrl;
    this.apiToken = options.apiToken?.trim() ?? '';
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  private async perform<T>(
    path: string,
    init: RequestInit,
    options: CloudflareImageRequestOptions,
    handler: (response: Response) => Promise<T>,
    accept = 'application/json',
  ): Promise<T> {
    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? this.timeoutMs;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const abort = () => controller.abort();
    if (options.signal) {
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener('abort', abort, { once: true });
    }

    try {
      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      const headers = new Headers(init.headers);
      if (!headers.has('Accept')) headers.set('Accept', accept);
      if (this.apiToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${this.apiToken}`);
      }
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const response = await fetch(`${this.baseUrl}${normalizedPath}`, {
        ...init,
        headers,
        signal: controller.signal,
      });
      return await handler(response);
    } catch (error) {
      if (timedOut) throw new CloudflareImageTimeoutError(error);
      throw error;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
    }
  }

  async request<T>(
    path: string,
    init: RequestInit = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<T> {
    return this.perform(path, init, options, async (response) => {
      const text = await response.text();
      if (!response.ok) throw createHttpError(response.status, text);
      if (!text) return undefined as T;
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new Error('Cloudflare Image returned invalid JSON');
      }
    });
  }

  async requestText(
    path: string,
    init: RequestInit = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<string> {
    return this.perform(
      path,
      init,
      options,
      async (response) => {
        const text = await response.text();
        if (!response.ok) throw createHttpError(response.status, text);
        return text;
      },
      'text/plain, application/json, */*',
    );
  }

  async requestBlob(
    path: string,
    init: RequestInit = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<Blob> {
    return this.perform(
      path,
      init,
      options,
      async (response) => {
        if (!response.ok) {
          const text = await response.text();
          throw createHttpError(response.status, text);
        }
        return response.blob();
      },
      '*/*',
    );
  }

  async requestRaw(
    path: string,
    init: RequestInit = {},
    options: CloudflareImageRequestOptions = {},
  ): Promise<Response> {
    return this.perform(
      path,
      init,
      options,
      async (response) => {
        if (!response.ok) {
          const text = await response.text();
          throw createHttpError(response.status, text);
        }
        return response;
      },
      '*/*',
    );
  }
}
