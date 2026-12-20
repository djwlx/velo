import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { resolveDataPaths } from '../../server/paths.js';
import { formatLocalDateTime } from '../../utils/time.js';

export const SYSTEM_LOG_LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as const;
export type SystemLogLevel = (typeof SYSTEM_LOG_LEVELS)[number];

export type SystemLogEntry = {
  id: string;
  level: SystemLogLevel;
  time: string;
  timeMs: number | null;
  message: string;
  fields: Record<string, unknown>;
  file: string;
  line: number;
};

const LOG_FILE_PATTERN = /^(\d{4}-\d{2}-\d{2})\.(?:info|error)\.log$/;
const CORE_FIELDS = new Set(['level', 'time', 'timeMs', 'pid', 'hostname']);
const NUMERIC_LEVELS: Record<number, SystemLogLevel> = {
  10: 'trace',
  20: 'debug',
  30: 'info',
  40: 'warn',
  50: 'error',
  60: 'fatal',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeLevel(value: unknown): SystemLogLevel | undefined {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if ((SYSTEM_LOG_LEVELS as readonly string[]).includes(normalized)) {
      return normalized as SystemLogLevel;
    }
    return undefined;
  }
  if (typeof value === 'number') return NUMERIC_LEVELS[value];
  return undefined;
}

function resolveTime(record: Record<string, unknown>): { time: string; timeMs: number | null } {
  const rawTimeMs = record.timeMs;
  if (typeof rawTimeMs === 'number' && Number.isFinite(rawTimeMs)) {
    const time =
      typeof record.time === 'string' ? record.time : formatLocalDateTime(new Date(rawTimeMs));
    return { time, timeMs: rawTimeMs };
  }

  const rawTime = record.time;
  if (typeof rawTime === 'number' && Number.isFinite(rawTime)) {
    return { time: formatLocalDateTime(new Date(rawTime)), timeMs: rawTime };
  }

  if (typeof rawTime === 'string') {
    const time = rawTime.trim();
    const parsable = time.includes(' ') && !time.includes('T') ? time.replace(' ', 'T') : time;
    const parsed = Date.parse(parsable);
    return { time, timeMs: Number.isFinite(parsed) ? parsed : null };
  }

  return { time: '', timeMs: null };
}

function extractFields(record: Record<string, unknown>): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (CORE_FIELDS.has(key)) continue;
    fields[key] = value;
  }
  return fields;
}

export function parseSystemLogLine(
  rawLine: string,
  file: string,
  line: number,
): SystemLogEntry | null {
  const trimmed = rawLine.trim();
  if (!trimmed) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;

  const level = normalizeLevel(parsed.level);
  if (!level) return null;

  const message =
    typeof parsed.msg === 'string'
      ? parsed.msg
      : typeof parsed.message === 'string'
        ? parsed.message
        : '';
  const { time, timeMs } = resolveTime(parsed);

  return {
    id: `${file}:${line}`,
    level,
    time,
    timeMs,
    message,
    fields: extractFields(parsed),
    file,
    line,
  };
}

function compareLogEntries(a: SystemLogEntry, b: SystemLogEntry): number {
  const aTime = a.timeMs ?? Number.NEGATIVE_INFINITY;
  const bTime = b.timeMs ?? Number.NEGATIVE_INFINITY;
  if (aTime !== bTime) return bTime - aTime;
  if (a.file !== b.file) return b.file.localeCompare(a.file);
  return b.line - a.line;
}

function getLogFileDate(name: string): string | undefined {
  return LOG_FILE_PATTERN.exec(name)?.[1];
}

async function listLogFiles(logsDir: string, date?: string): Promise<string[]> {
  try {
    const entries = await readdir(logsDir, { withFileTypes: true });
    return entries
      .filter((entry) => {
        if (!entry.isFile()) return false;
        const fileDate = getLogFileDate(entry.name);
        return Boolean(fileDate) && (!date || fileDate === date);
      })
      .map((entry) => entry.name)
      .sort()
      .reverse();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

export async function listSystemLogDates(logsDir = resolveDataPaths().logs): Promise<string[]> {
  try {
    const entries = await readdir(logsDir, { withFileTypes: true });
    const dates = new Set<string>();
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const fileDate = getLogFileDate(entry.name);
      if (fileDate) dates.add(fileDate);
    }
    return [...dates].sort().reverse();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

export async function listSystemLogEntries(
  logsDir = resolveDataPaths().logs,
  date?: string,
): Promise<SystemLogEntry[]> {
  const files = await listLogFiles(logsDir, date);
  const entries: SystemLogEntry[] = [];

  for (const file of files) {
    const content = await readFile(path.join(logsDir, file), 'utf8');
    const lines = content.split(/\r?\n/);
    for (const [index, rawLine] of lines.entries()) {
      const entry = parseSystemLogLine(rawLine, file, index + 1);
      if (entry) entries.push(entry);
    }
  }

  entries.sort(compareLogEntries);
  return entries;
}
