import type { SystemLogLevel } from '@/services/log';

export const SYSTEM_LOG_LEVELS: SystemLogLevel[] = [
  'trace',
  'debug',
  'info',
  'warn',
  'error',
  'fatal',
];

export const LEVEL_META: Record<
  SystemLogLevel,
  { label: string; color: 'grey' | 'blue' | 'green' | 'orange' | 'red' }
> = {
  trace: { label: 'TRACE', color: 'grey' },
  debug: { label: 'DEBUG', color: 'blue' },
  info: { label: 'INFO', color: 'green' },
  warn: { label: 'WARN', color: 'orange' },
  error: { label: 'ERROR', color: 'red' },
  fatal: { label: 'FATAL', color: 'red' },
};

export function formatDateOnly(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatFieldValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === null) return 'null';
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    if (typeof record.stack === 'string') {
      const { stack, ...rest } = record;
      const restText = Object.keys(rest).length
        ? JSON.stringify(rest, null, 2)
        : '';
      return [restText, stack].filter(Boolean).join('\n');
    }
    try {
      return JSON.stringify(value, null, 2) ?? String(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}
