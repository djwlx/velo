export type AstrBotQueryPrimitive = string | number | boolean;

export type AstrBotQueryValue = AstrBotQueryPrimitive | AstrBotQueryPrimitive[] | null | undefined;

export function encodePathSegment(value: string | number | boolean): string {
  return encodeURIComponent(String(value));
}

export function buildQueryString(query: Record<string, AstrBotQueryValue> = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) search.append(key, String(item));
      continue;
    }
    search.append(key, String(value));
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : '';
}

export function withQuery(path: string, query: Record<string, AstrBotQueryValue> = {}): string {
  return `${path}${buildQueryString(query)}`;
}

function appendMultipartValue(form: FormData, key: string, value: unknown): void {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    for (const item of value) appendMultipartValue(form, key, item);
    return;
  }
  if (typeof value === 'string') {
    form.append(key, value);
    return;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    form.append(key, String(value));
    return;
  }
  if (value instanceof Blob) {
    const filename = typeof File !== 'undefined' && value instanceof File ? value.name : key;
    form.append(key, value, filename);
    return;
  }
  if (value instanceof Uint8Array) {
    form.append(key, new Blob([new Uint8Array(value)]), key);
    return;
  }
  if (value instanceof ArrayBuffer) {
    form.append(key, new Blob([value]), key);
    return;
  }
  throw new Error(`Unsupported multipart field: ${key}`);
}

export function toFormData(fields: object): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    appendMultipartValue(form, key, value);
  }
  return form;
}

export function buildJsonInit(method: string, body: unknown): RequestInit {
  return body === undefined ? { method } : { method, body: JSON.stringify(body) };
}

export function buildMixedInit(method: string, body: unknown): RequestInit {
  if (body === undefined) return { method };
  if (body instanceof FormData) return { method, body };
  return { method, body: JSON.stringify(body) };
}
