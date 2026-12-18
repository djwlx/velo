import type {
  PicCachePreset,
  PicProviderCacheStats,
} from '@/services/integration';

export function formatDateInput(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateParts(value: string): [number, number, number] | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function addDays(value: string, days: number): string {
  const parts = parseDateParts(value);
  if (!parts) return value;
  return formatDateInput(new Date(parts[0], parts[1] - 1, parts[2] + days));
}

export function addMonths(value: string, months: number): string {
  const parts = parseDateParts(value);
  if (!parts) return value;
  const [year, month, day] = parts;
  const monthIndex = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(monthIndex / 12);
  const targetMonth = ((monthIndex % 12) + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return formatDateInput(
    new Date(targetYear, targetMonth, Math.min(day, maxDay))
  );
}

export function diffDaysInclusive(startDate: string, endDate: string): number {
  const start = parseDateParts(startDate);
  const end = parseDateParts(endDate);
  if (!start || !end) return 0;
  const startMs = Date.UTC(start[0], start[1] - 1, start[2]);
  const endMs = Date.UTC(end[0], end[1] - 1, end[2]);
  return Math.floor((endMs - startMs) / 86_400_000) + 1;
}

export function formatRanges(ranges: PicProviderCacheStats['ranges']): string {
  if (!ranges.length) return '暂无';
  return ranges
    .map((range) =>
      range.startDate === range.endDate
        ? range.startDate
        : `${range.startDate} ~ ${range.endDate}`
    )
    .join('、');
}

export function computePresetRange(
  stats: PicProviderCacheStats | undefined,
  preset: PicCachePreset,
  today: string
): { startDate: string; endDate: string } {
  if (preset === 'custom') return { startDate: today, endDate: today };
  const earliestStart = stats?.ranges.length
    ? stats.ranges.reduce(
        (earliest, range) =>
          range.startDate < earliest ? range.startDate : earliest,
        stats.ranges[0]?.startDate ?? today
      )
    : null;
  if (preset === 'previousWeek') {
    if (earliestStart) {
      return {
        startDate: addDays(earliestStart, -7),
        endDate: addDays(earliestStart, -1),
      };
    }
    return { startDate: addDays(today, -6), endDate: today };
  }
  if (earliestStart) {
    return {
      startDate: addMonths(earliestStart, -3),
      endDate: addDays(earliestStart, -1),
    };
  }
  return { startDate: addMonths(today, -3), endDate: today };
}
