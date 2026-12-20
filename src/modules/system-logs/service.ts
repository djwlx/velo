import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { fail, success } from '../../utils/response.js';
import { formatLocalDate } from '../../utils/time.js';
import { SYSTEM_LOG_LEVELS, listSystemLogDates, listSystemLogEntries } from './log-files.js';
import type { SystemLogEntry, SystemLogLevel } from './log-files.js';

export const DEFAULT_SYSTEM_LOG_PAGE_SIZE = 50;
export const MAX_SYSTEM_LOG_PAGE_SIZE = 200;

const LOG_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export type SystemLogQuery = {
  date: string;
  level?: SystemLogLevel;
  page: number;
  pageSize: number;
};

export type SystemLogQueryError = 'invalidPagination' | 'invalidLogLevel' | 'invalidLogDate';

export type ParsedSystemLogQuery =
  | { ok: true; value: SystemLogQuery }
  | { ok: false; message: SystemLogQueryError };

export type SystemLogsPage = {
  date: string;
  availableDates: string[];
  items: SystemLogEntry[];
  total: number;
  page: number;
  pageSize: number;
  levelCounts: Record<SystemLogLevel, number>;
};

export function isValidLogDate(value: string): boolean {
  const match = LOG_DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function parsePageValue(
  value: string | undefined,
  fallback: number,
  max: number,
): number | undefined {
  const raw = value?.trim();
  if (!raw) return fallback;
  if (!/^\d+$/.test(raw)) return undefined;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) return undefined;
  return parsed;
}

export function parseSystemLogQuery(input: {
  date?: string;
  level?: string;
  page?: string;
  pageSize?: string;
}): ParsedSystemLogQuery {
  const date = input.date?.trim() || formatLocalDate();
  if (!isValidLogDate(date)) {
    return { ok: false, message: 'invalidLogDate' };
  }

  const rawLevel = input.level?.trim().toLowerCase();
  let level: SystemLogLevel | undefined;
  if (rawLevel) {
    if (!(SYSTEM_LOG_LEVELS as readonly string[]).includes(rawLevel)) {
      return { ok: false, message: 'invalidLogLevel' };
    }
    level = rawLevel as SystemLogLevel;
  }

  const page = parsePageValue(input.page, 1, Number.MAX_SAFE_INTEGER);
  const pageSize = parsePageValue(
    input.pageSize,
    DEFAULT_SYSTEM_LOG_PAGE_SIZE,
    MAX_SYSTEM_LOG_PAGE_SIZE,
  );
  if (page === undefined || pageSize === undefined) {
    return { ok: false, message: 'invalidPagination' };
  }

  return {
    ok: true,
    value: {
      date,
      ...(level ? { level } : {}),
      page,
      pageSize,
    },
  };
}

function createEmptyLevelCounts(): Record<SystemLogLevel, number> {
  return { trace: 0, debug: 0, info: 0, warn: 0, error: 0, fatal: 0 };
}

export async function getSystemLogsPage(
  query: SystemLogQuery,
  logsDir?: string,
): Promise<SystemLogsPage> {
  const [entries, availableDates] = await Promise.all([
    listSystemLogEntries(logsDir, query.date),
    listSystemLogDates(logsDir),
  ]);
  const levelCounts = createEmptyLevelCounts();
  for (const entry of entries) levelCounts[entry.level] += 1;

  const filtered = query.level ? entries.filter((entry) => entry.level === query.level) : entries;
  const offset = (query.page - 1) * query.pageSize;
  const items = Number.isSafeInteger(offset) ? filtered.slice(offset, offset + query.pageSize) : [];

  return {
    date: query.date,
    availableDates,
    items,
    total: filtered.length,
    page: query.page,
    pageSize: query.pageSize,
    levelCounts,
  };
}

export const getSystemLogsHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const parsed = parseSystemLogQuery({
    date: c.req.query('date'),
    level: c.req.query('level'),
    page: c.req.query('page'),
    pageSize: c.req.query('pageSize'),
  });
  if (!parsed.ok) {
    return c.json(fail(parsed.message, ErrorCode.ValidationFailed), 400);
  }

  const offset = (parsed.value.page - 1) * parsed.value.pageSize;
  if (!Number.isSafeInteger(offset)) {
    return c.json(fail('pageTooLarge', ErrorCode.ValidationFailed), 400);
  }

  try {
    const data = await getSystemLogsPage(parsed.value);
    return c.json(success(data));
  } catch (error) {
    c.get('logger').error({ err: error }, 'read system logs failed');
    return c.json(fail('internalError', ErrorCode.InternalError), 500);
  }
};
