export const DEFAULT_MANGA_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const DEFAULT_TIMEOUT_MS = 15_000;

export class MangaProviderError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'MangaProviderError';
    this.status = status;
  }
}

export type ProviderFetchOptions = {
  method?: string;
  headers?: Record<string, string | undefined>;
  body?: BodyInit;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Return non-2xx responses instead of throwing so callers can inspect status/body. */
  allowNonOk?: boolean;
};

export async function providerFetch(
  url: string,
  options: ProviderFetchOptions = {},
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const externalSignal = options.signal;
  const abort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', abort, { once: true });
  }

  try {
    const headers = new Headers();
    for (const [key, value] of Object.entries(options.headers ?? {})) {
      if (value !== undefined) headers.set(key, value);
    }
    if (!headers.has('User-Agent')) headers.set('User-Agent', DEFAULT_MANGA_USER_AGENT);
    if (!headers.has('Accept')) headers.set('Accept', '*/*');

    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body,
      signal: controller.signal,
      redirect: 'follow',
    });
    if (!response.ok && !options.allowNonOk) {
      throw new MangaProviderError(`HTTP ${response.status}`, response.status);
    }
    return response;
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', abort);
  }
}
