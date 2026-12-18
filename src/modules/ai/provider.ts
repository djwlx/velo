export type AiProviderConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
};

export type AiConnectionResult = {
  connected: boolean;
  latencyMs: number;
  error?: string;
};

export type AiModelsResult = {
  connected: boolean;
  models: string[];
  error?: string;
};

const DEFAULT_TIMEOUT_MS = 10_000;

export function normalizeAiBaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname || url.username || url.password || url.search || url.hash) return null;
    let pathname = url.pathname.replace(/\/+$/, '');
    if (pathname.endsWith('/chat/completions')) {
      pathname = pathname.slice(0, -'/chat/completions'.length);
    }
    return `${url.origin}${pathname}`;
  } catch {
    return null;
  }
}

function extractErrorMessage(text: string): string | null {
  if (!text) return null;
  try {
    const payload: unknown = JSON.parse(text);
    if (!payload || typeof payload !== 'object') return null;
    const record = payload as Record<string, unknown>;
    const nested = record.error;
    if (nested && typeof nested === 'object') {
      const message = (nested as Record<string, unknown>).message;
      if (typeof message === 'string' && message) return message;
    }
    const message = record.message ?? record.detail;
    return typeof message === 'string' && message ? message : null;
  } catch {
    return null;
  }
}

function parseModelIds(text: string): string[] {
  try {
    const payload: unknown = JSON.parse(text);
    const entries =
      payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)
        ? ((payload as { data: unknown[] }).data ?? [])
        : Array.isArray(payload)
          ? payload
          : [];
    const ids = new Set<string>();
    for (const entry of entries) {
      if (typeof entry === 'string') {
        if (entry.trim()) ids.add(entry.trim());
        continue;
      }
      if (!entry || typeof entry !== 'object') continue;
      const record = entry as Record<string, unknown>;
      const id = record.id ?? record.model ?? record.name;
      if (typeof id === 'string' && id.trim()) ids.add(id.trim());
    }
    return [...ids];
  } catch {
    return [];
  }
}

async function requestModels(
  config: Pick<AiProviderConfig, 'baseUrl' | 'apiKey'>,
  signal?: AbortSignal,
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  const abort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', abort, { once: true });
  }

  try {
    const headers = new Headers({ Accept: 'application/json' });
    if (config.apiKey) headers.set('Authorization', `Bearer ${config.apiKey}`);
    const response = await fetch(`${config.baseUrl}/models`, {
      headers,
      signal: controller.signal,
    });
    const text = await response.text().catch(() => '');
    if (!response.ok) {
      const message = extractErrorMessage(text);
      return {
        ok: false,
        error: `HTTP ${response.status}${message ? `: ${message}` : ''}`,
      };
    }
    return { ok: true, text };
  } catch (error) {
    return {
      ok: false,
      error: controller.signal.aborted
        ? '请求超时'
        : error instanceof Error
          ? error.message
          : String(error),
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export async function testAiProvider(
  config: Pick<AiProviderConfig, 'baseUrl' | 'apiKey'>,
  signal?: AbortSignal,
): Promise<AiConnectionResult> {
  const startedAt = Date.now();
  const result = await requestModels(config, signal);
  if (!result.ok) {
    return { connected: false, latencyMs: Date.now() - startedAt, error: result.error };
  }
  return { connected: true, latencyMs: Date.now() - startedAt };
}

export async function listAiProviderModels(
  config: Pick<AiProviderConfig, 'baseUrl' | 'apiKey'>,
  signal?: AbortSignal,
): Promise<AiModelsResult> {
  const result = await requestModels(config, signal);
  if (!result.ok) return { connected: false, models: [], error: result.error };
  return { connected: true, models: parseModelIds(result.text) };
}
