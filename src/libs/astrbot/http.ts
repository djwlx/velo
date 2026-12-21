import { withQuery } from './request.js';
import type { AstrBotQueryValue } from './request.js';
import type { AstrBotClientOptions, AstrBotRequestOptions } from './types.js';

const DEFAULT_TIMEOUT_MS = 10_000;

export class AstrBotTimeoutError extends Error {
  constructor(cause?: unknown) {
    super('AstrBot request timed out', cause === undefined ? undefined : { cause });
    this.name = 'AstrBotTimeoutError';
  }
}

export function normalizeAstrBotBaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname || url.username || url.password || url.search || url.hash) {
      return null;
    }
    let pathname = url.pathname.replace(/\/+$/, '');
    if (pathname.endsWith('/api/v1')) pathname = pathname.slice(0, -'/api/v1'.length);
    return `${url.origin}${pathname}`;
  } catch {
    return null;
  }
}

function extractErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  const message = record.message ?? record.detail;
  return typeof message === 'string' && message ? message : null;
}

function createHttpError(status: number, payload: unknown): Error {
  const message = extractErrorMessage(payload);
  return new Error(`AstrBot request failed (HTTP ${status})${message ? `: ${message}` : ''}`);
}

function createEnvelopeError(payload: Record<string, unknown>): Error {
  const message = payload.message;
  return new Error(
    typeof message === 'string' && message ? message : 'AstrBot returned failure status',
  );
}

/** AstrBot SDK 的共享 HTTP 客户端，统一处理鉴权、超时和响应信封。 */
export class HttpClient {
  readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(options: AstrBotClientOptions) {
    const baseUrl = normalizeAstrBotBaseUrl(options.baseUrl);
    if (!baseUrl) throw new Error('Invalid AstrBot base URL');
    this.baseUrl = baseUrl;
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  private async perform<T>(
    path: string,
    init: RequestInit,
    options: AstrBotRequestOptions,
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
      headers.set('X-API-Key', this.apiKey);
      // 仅字符串请求体按 JSON 处理，FormData 等交给 fetch 自动生成 Content-Type。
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
      if (timedOut) {
        throw new AstrBotTimeoutError(error);
      }
      throw error;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
    }
  }

  async request<T>(
    path: string,
    init: RequestInit = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.perform(path, init, options, async (response) => {
      const text = await response.text();
      let payload: unknown = null;
      if (text) {
        try {
          payload = JSON.parse(text);
        } catch {
          if (!response.ok) throw createHttpError(response.status, null);
          throw new Error('AstrBot returned invalid JSON');
        }
      }

      if (!response.ok) throw createHttpError(response.status, payload);

      if (payload && typeof payload === 'object' && 'status' in payload) {
        const envelope = payload as Record<string, unknown>;
        if (envelope.status !== 'ok') throw createEnvelopeError(envelope);
        return envelope.data as T;
      }
      return payload as T;
    });
  }

  async requestText(
    path: string,
    init: RequestInit = {},
    options: AstrBotRequestOptions = {},
  ): Promise<string> {
    return this.perform(
      path,
      init,
      options,
      async (response) => {
        const text = await response.text();
        if (!response.ok) {
          let payload: unknown = null;
          try {
            payload = text ? JSON.parse(text) : null;
          } catch {
            payload = null;
          }
          throw createHttpError(response.status, payload);
        }
        if (!text) return '';

        const contentType = response.headers.get('content-type') ?? '';
        if (contentType.includes('application/json')) {
          try {
            const payload: unknown = JSON.parse(text);
            if (payload && typeof payload === 'object' && 'status' in payload) {
              const envelope = payload as Record<string, unknown>;
              if (envelope.status !== 'ok') throw createEnvelopeError(envelope);
              return typeof envelope.data === 'string' ? envelope.data : text;
            }
          } catch (error) {
            if (error instanceof SyntaxError) return text;
            throw error;
          }
        }
        return text;
      },
      'text/plain, text/html, application/javascript, application/json',
    );
  }

  async requestBlob(
    path: string,
    init: RequestInit = {},
    options: AstrBotRequestOptions = {},
  ): Promise<Blob> {
    return this.perform(
      path,
      init,
      options,
      async (response) => {
        if (!response.ok) {
          const text = await response.text();
          let payload: unknown = null;
          try {
            payload = text ? JSON.parse(text) : null;
          } catch {
            payload = null;
          }
          throw createHttpError(response.status, payload);
        }
        return response.blob();
      },
      '*/*',
    );
  }

  async requestRaw(
    path: string,
    init: RequestInit = {},
    options: AstrBotRequestOptions = {},
  ): Promise<Response> {
    return this.perform(
      path,
      init,
      options,
      async (response) => {
        if (!response.ok) {
          const text = await response.text();
          let payload: unknown = null;
          try {
            payload = text ? JSON.parse(text) : null;
          } catch {
            payload = null;
          }
          throw createHttpError(response.status, payload);
        }
        return response;
      },
      '*/*',
    );
  }

  buildWebSocketUrl(path: string, params: Record<string, AstrBotQueryValue> = {}): string {
    const merged = { ...params };
    if (!merged.api_key && !merged.key) merged.api_key = this.apiKey;
    const url = new URL(withQuery(path.startsWith('/') ? path : `/${path}`, merged), this.baseUrl);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url.toString();
  }
}
