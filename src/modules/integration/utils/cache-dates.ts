import { formatLocalDate } from '../../../utils/time.js';

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDateParts(date: string): [number, number, number] | null {
  const match = DATE_PATTERN.exec(date.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return [year, month, day];
}

export function isValidDateString(value: string): boolean {
  return parseDateParts(value) !== null;
}

export function formatUtcDate(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(date: string, days: number): string {
  const parts = parseDateParts(date);
  if (!parts) throw new Error(`Invalid date: ${date}`);
  const [year, month, day] = parts;
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return formatUtcDate(next);
}

export function addMonths(date: string, months: number): string {
  const parts = parseDateParts(date);
  if (!parts) throw new Error(`Invalid date: ${date}`);
  const [year, month, day] = parts;
  const monthIndex = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(monthIndex / 12);
  const targetMonth = ((monthIndex % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(day, maxDay);
  return formatUtcDate(new Date(Date.UTC(targetYear, targetMonth, targetDay)));
}

export function diffDaysInclusive(startDate: string, endDate: string): number {
  const start = parseDateParts(startDate);
  const end = parseDateParts(endDate);
  if (!start || !end) throw new Error('Invalid date range');
  const startMs = Date.UTC(start[0], start[1] - 1, start[2]);
  const endMs = Date.UTC(end[0], end[1] - 1, end[2]);
  return Math.floor((endMs - startMs) / 86_400_000) + 1;
}

/** 把 YYYY-MM-DD 转成当天 UTC 中午，避免时区导致日期跨天。 */
export function dateStringToDate(date: string): Date {
  const parts = parseDateParts(date);
  if (!parts) throw new Error(`Invalid date: ${date}`);
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12));
}

export function todayDateString(): string {
  return formatLocalDate(new Date());
}
