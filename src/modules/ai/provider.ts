import { randomUUID } from 'node:crypto';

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

export type AiChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export type AiChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string | AiChatContentPart[];
};

export type AiChatResult = { ok: true; text: string } | { ok: false; error: string };

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_CHAT_TIMEOUT_MS = 90_000;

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

function isOpenCodeInference(baseUrl: string): boolean {
  try {
    const hostname = new URL(baseUrl).hostname.toLowerCase();
    return hostname === 'opencode.ai' || hostname.endsWith('.opencode.ai');
  } catch {
    return false;
  }
}

function createProviderHeaders(
  config: Pick<AiProviderConfig, 'baseUrl' | 'apiKey'>,
  options: { json?: boolean } = {},
): Headers {
  const headers = new Headers({ Accept: 'application/json' });
  if (options.json) headers.set('Content-Type', 'application/json');
  if (config.apiKey) headers.set('Authorization', `Bearer ${config.apiKey}`);
  if (isOpenCodeInference(config.baseUrl)) {
    headers.set('x-opencode-session', randomUUID());
  }
  return headers;
}

function createRequestSignal(
  timeoutMs: number,
  signal?: AbortSignal,
): { signal: AbortSignal; cleanup: () => void; isAborted: () => boolean } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', abort, { once: true });
  }
  return {
    signal: controller.signal,
    isAborted: () => controller.signal.aborted,
    cleanup: () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    },
  };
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
  const requestSignal = createRequestSignal(DEFAULT_TIMEOUT_MS, signal);
  try {
    const headers = createProviderHeaders(config);
    const response = await fetch(`${config.baseUrl}/models`, {
      headers,
      signal: requestSignal.signal,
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
      error: requestSignal.isAborted()
        ? '请求超时'
        : error instanceof Error
          ? error.message
          : String(error),
    };
  } finally {
    requestSignal.cleanup();
  }
}

function extractChatText(text: string): string | null {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== 'object') return null;
  const message = (choices[0] as { message?: unknown }).message;
  if (!message || typeof message !== 'object') return null;
  const content = (message as { content?: unknown }).content;
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return null;
  const parts = content
    .map((part) => {
      if (!part || typeof part !== 'object') return '';
      const textPart = (part as { text?: unknown }).text;
      return typeof textPart === 'string' ? textPart : '';
    })
    .join('');
  return parts || null;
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

export async function createAiChatCompletion(
  config: AiProviderConfig,
  messages: AiChatMessage[],
  options: {
    signal?: AbortSignal;
    timeoutMs?: number;
    temperature?: number;
    maxTokens?: number;
  } = {},
): Promise<AiChatResult> {
  const requestSignal = createRequestSignal(
    options.timeoutMs ?? DEFAULT_CHAT_TIMEOUT_MS,
    options.signal,
  );
  try {
    const headers = createProviderHeaders(config, { json: true });
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      signal: requestSignal.signal,
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: options.temperature ?? 0.2,
        max_tokens: options.maxTokens ?? 512,
      }),
    });
    const text = await response.text().catch(() => '');
    if (!response.ok) {
      const message = extractErrorMessage(text);
      return {
        ok: false,
        error: `HTTP ${response.status}${message ? `: ${message}` : ''}`,
      };
    }
    const content = extractChatText(text);
    if (!content) return { ok: false, error: 'AI 返回内容为空或格式无效' };
    return { ok: true, text: content };
  } catch (error) {
    return {
      ok: false,
      error: requestSignal.isAborted()
        ? '请求超时'
        : error instanceof Error
          ? error.message
          : String(error),
    };
  } finally {
    requestSignal.cleanup();
  }
}
