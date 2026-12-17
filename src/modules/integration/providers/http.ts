export const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const DEFAULT_TIMEOUT_MS = 12_000;

export class ProviderHttpError extends Error {
  readonly status: number;

  constructor(status: number, message = `Upstream request failed: HTTP ${status}`) {
    super(message);
    this.name = 'ProviderHttpError';
    this.status = status;
  }
}

export type RequestQuery = Record<string, string | number | boolean | undefined | null>;

export type RequestOptions = {
  params?: RequestQuery;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  method?: string;
  body?: string;
};

export type TextResponse = {
  response: Response;
  text: string;
};

export type JsonResponse<T> = {
  response: Response;
  data: T;
};

export function buildUrl(base: string, params?: RequestQuery): string {
  const url = new URL(base);
  if (!params) return url.href;
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    url.searchParams.set(key, String(value));
  }
  return url.href;
}

export async function fetchText(
  url: string,
  options: RequestOptions = {},
): Promise<TextResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  const externalSignal = options.signal;
  const abort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', abort, { once: true });
  }

  try {
    const headers = new Headers(options.headers ?? {});
    if (!headers.has('User-Agent')) headers.set('User-Agent', DEFAULT_USER_AGENT);
    if (!headers.has('Accept')) headers.set('Accept', '*/*');

    const response = await fetch(buildUrl(url, options.params), {
      method: options.method ?? 'GET',
      headers,
      body: options.body,
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) throw new ProviderHttpError(response.status);
    return { response, text };
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', abort);
  }
}

export async function fetchJson<T>(
  url: string,
  options: RequestOptions = {},
): Promise<JsonResponse<T>> {
  const { response, text } = await fetchText(url, options);
  let data: T;
  try {
    data = JSON.parse(text) as T;
  } catch {
    throw new Error(`Upstream returned invalid JSON: ${url}`);
  }
  return { response, data };
}

export async function probeUrl(
  url: string,
  options: RequestOptions = {},
): Promise<boolean> {
  try {
    const { response } = await fetchText(url, {
      ...options,
      timeoutMs: options.timeoutMs ?? 8_000,
    });
    return response.ok;
  } catch {
    return false;
  }
}
