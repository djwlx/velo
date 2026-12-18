import { getConfig, setConfig } from '../../config/repository.js';
import { ConfigKey } from '../../config/types.js';
import { addDays } from '../cache-dates.js';

export type ExternalCacheRangeRow = {
  source: string;
  startDate: string;
  endDate: string;
};

type StoredCacheRange = { startDate: string; endDate: string };

function readCacheRanges(): Record<string, StoredCacheRange[]> {
  const raw = getConfig(ConfigKey.picCacheRanges)?.value;
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, StoredCacheRange[]> = {};
    for (const [source, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(value)) continue;
      const ranges: StoredCacheRange[] = [];
      for (const item of value) {
        if (!item || typeof item !== 'object') continue;
        const range = item as Record<string, unknown>;
        if (typeof range.startDate !== 'string' || typeof range.endDate !== 'string') continue;
        ranges.push({ startDate: range.startDate, endDate: range.endDate });
      }
      ranges.sort((a, b) => a.startDate.localeCompare(b.startDate));
      if (ranges.length) result[source] = ranges;
    }
    return result;
  } catch {
    return {};
  }
}

function writeCacheRanges(ranges: Record<string, StoredCacheRange[]>): void {
  setConfig(ConfigKey.picCacheRanges, JSON.stringify(ranges));
}

export function isCacheDayCovered(source: string, date: string): boolean {
  const ranges = readCacheRanges()[source] ?? [];
  return ranges.some((range) => range.startDate <= date && range.endDate >= date);
}

export function addCacheCoveredDay(source: string, date: string): void {
  const allRanges = readCacheRanges();
  const existing = allRanges[source] ?? [];
  const sorted = [...existing, { startDate: date, endDate: date }].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  );
  const merged: StoredCacheRange[] = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (!last) {
      merged.push({ ...range });
      continue;
    }
    if (range.startDate <= addDays(last.endDate, 1)) {
      if (range.endDate > last.endDate) last.endDate = range.endDate;
      continue;
    }
    merged.push({ ...range });
  }
  allRanges[source] = merged;
  writeCacheRanges(allRanges);
}

export function listAllCacheRanges(): ExternalCacheRangeRow[] {
  return Object.entries(readCacheRanges())
    .flatMap(([source, ranges]) => ranges.map((range) => ({ source, ...range })))
    .sort(
      (a, b) =>
        a.source.localeCompare(b.source) || a.startDate.localeCompare(b.startDate),
    );
}

export function clearCacheRanges(provider?: string): void {
  if (!provider) {
    writeCacheRanges({});
    return;
  }
  const allRanges = readCacheRanges();
  if (!allRanges[provider]) return;
  delete allRanges[provider];
  writeCacheRanges(allRanges);
}

export function trimCacheRanges(cutoffDate: string, provider?: string): void {
  const allRanges = readCacheRanges();
  const entries = provider
    ? ([[provider, allRanges[provider] ?? []]] as Array<[string, StoredCacheRange[]]>)
    : Object.entries(allRanges);
  for (const [source, ranges] of entries) {
    const kept: StoredCacheRange[] = [];
    for (const range of ranges) {
      if (range.endDate < cutoffDate) continue;
      kept.push({
        startDate: range.startDate < cutoffDate ? cutoffDate : range.startDate,
        endDate: range.endDate,
      });
    }
    if (kept.length) allRanges[source] = kept;
    else delete allRanges[source];
  }
  writeCacheRanges(allRanges);
}
