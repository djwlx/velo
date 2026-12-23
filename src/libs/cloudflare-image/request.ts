import type { CloudflareImageUploadInput } from './types.js';

export type CloudflareImageQueryPrimitive = string | number | boolean;

export type CloudflareImageQueryValue =
  | CloudflareImageQueryPrimitive
  | CloudflareImageQueryPrimitive[]
  | null
  | undefined;

export function encodePath(value: string): string {
  return value
    .replace(/^\/+/, '')
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function buildQueryString(query: object = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) search.append(key, String(item));
      continue;
    }
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      search.append(key, String(value));
    }
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : '';
}

export function withQuery(path: string, query: object = {}): string {
  return `${path}${buildQueryString(query)}`;
}

export function toBlob(file: CloudflareImageUploadInput, contentType?: string): Blob {
  if (file instanceof Blob) {
    if (contentType && contentType !== file.type) {
      return new Blob([file], { type: contentType });
    }
    return file;
  }
  const bytes = file instanceof Uint8Array ? new Uint8Array(file) : file;
  return new Blob([bytes], contentType ? { type: contentType } : {});
}

export function appendFormFile(
  form: FormData,
  field: string,
  file: CloudflareImageUploadInput,
  options: { filename?: string; contentType?: string } = {},
): void {
  const defaultFilename =
    typeof File !== 'undefined' && file instanceof File && file.name ? file.name : 'file';
  const filename = options.filename?.trim() || defaultFilename;
  form.append(field, toBlob(file, options.contentType), filename);
}

export function appendFormValue(
  form: FormData,
  key: string,
  value: string | number | boolean | undefined | null,
): void {
  if (value === undefined || value === null) return;
  form.append(key, String(value));
}
