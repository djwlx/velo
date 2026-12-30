import type { PicProvider, PicRequestOptions, ProviderPic } from '../types.js';
import { addDays, dateStringToDate } from '../utils/cache-dates.js';
import {
  readHtmlAttribute,
  resolveHttpsUrl,
  shuffled,
  stripHtml,
  underscoreSearchPhrase,
} from '../utils/providers.js';
import { buildUrl, fetchText, probeUrl } from './http.js';

const GELBOORU_BASE = 'https://gelbooru.com';
const GELBOORU_REFERER = 'https://gelbooru.com/';
const GELBOORU_PAGE_SIZE = 42;
const GELBOORU_MAX_PAGES = 1000;
const GELBOORU_DETAIL_CONCURRENCY = 6;
const GELBOORU_BOUNDARY_TTL_MS = 30 * 60 * 1000;
const dateBoundaryCache = new Map<string, { time: number; id: number | null }>();

function extractPostIds(html: string): string[] {
  const ids = new Set<string>();
  const hrefPattern = /href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefPattern.exec(html))) {
    const raw = match[1] ?? match[2] ?? '';
    if (!/page=post/i.test(raw) || !/s=view/i.test(raw)) continue;
    const url = resolveHttpsUrl(raw, `${GELBOORU_BASE}/`, ['gelbooru.com']);
    if (!url) continue;
    const id = new URL(url).searchParams.get('id') ?? '';
    if (/^[1-9]\d{0,11}$/.test(id)) ids.add(id);
  }
  return [...ids];
}

function extractOriginalImage(html: string): string | null {
  const anchorPattern = /<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorPattern.exec(html))) {
    const text = stripHtml(match[3] ?? '');
    if (!/original image/i.test(text)) continue;
    const url = resolveHttpsUrl(match[1] ?? match[2], `${GELBOORU_BASE}/`, ['gelbooru.com']);
    if (url) return url;
  }

  const imagePattern = /<img\b[^>]*>/gi;
  while ((match = imagePattern.exec(html))) {
    const tag = match[0];
    if (readHtmlAttribute(tag, 'id') !== 'image') continue;
    const raw = readHtmlAttribute(tag, 'src') || readHtmlAttribute(tag, 'data-src');
    const url = resolveHttpsUrl(raw, `${GELBOORU_BASE}/`, ['gelbooru.com']);
    if (url) return url;
  }
  return null;
}

function extractTitle(html: string, id: string): string {
  const raw = /<title>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '';
  const title = stripHtml(raw).split(' - Image View')[0]?.trim();
  return title || `Gelbooru #${id}`;
}

function extractTags(html: string): string[] {
  const tags = new Set<string>();
  const linkPattern = /<a\b[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = linkPattern.exec(html))) {
    const tag = /<a\b[^>]*>/i.exec(match[0])?.[0] ?? '';
    const href = readHtmlAttribute(tag, 'href');
    if (!/\bpage=post\b/i.test(href) || !/\bs=list\b/i.test(href) || !/\btags=/i.test(href)) {
      continue;
    }
    const name = stripHtml(match[1] ?? '');
    if (name && name.length <= 200 && !/^posts?$/i.test(name)) tags.add(name);
  }
  return [...tags];
}

async function loadPostById(
  id: string,
  headers: Record<string, string>,
  signal?: AbortSignal,
  publishedAt?: Date,
): Promise<ProviderPic | null> {
  const pageUrl = buildUrl(`${GELBOORU_BASE}/index.php`, {
    page: 'post',
    s: 'view',
    id,
  });
  const { text: detailHtml } = await fetchText(pageUrl, {
    headers,
    signal,
  });
  const url = extractOriginalImage(detailHtml);
  if (!url) return null;
  return {
    id,
    title: extractTitle(detailHtml, id),
    url,
    pageUrl,
    tags: extractTags(detailHtml),
    ...(publishedAt ? { publishedAt } : {}),
    images: [{ url }],
  };
}

type GelbooruListPage = {
  ids: string[];
  hasNext: boolean;
};

function paginatorHasNext(html: string, nextPid: number, count: number): boolean {
  const startTag = /<div\b[^>]*\bid\s*=\s*["']paginator["'][^>]*>/i.exec(html);
  if (!startTag) return count >= GELBOORU_PAGE_SIZE;
  const end = html.indexOf('</div>', startTag.index + startTag[0].length);
  const paginator = html.slice(startTag.index, end === -1 ? undefined : end);
  const anchorPattern = /<a\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorPattern.exec(paginator))) {
    const href = readHtmlAttribute(match[0], 'href');
    if (!href) continue;
    try {
      const url = new URL(href, `${GELBOORU_BASE}/`);
      if (
        url.searchParams.get('page') === 'post' &&
        url.searchParams.get('s') === 'list' &&
        Number(url.searchParams.get('pid')) === nextPid
      ) {
        return true;
      }
    } catch {
      // Ignore malformed pagination links.
    }
  }
  return false;
}

async function fetchListPage(
  headers: Record<string, string>,
  tags: string,
  pid: number,
  signal?: AbortSignal,
): Promise<GelbooruListPage> {
  const listUrl = buildUrl(`${GELBOORU_BASE}/index.php`, {
    page: 'post',
    s: 'list',
    tags,
    pid,
  });
  const { text } = await fetchText(listUrl, { headers, signal });
  const ids = extractPostIds(text);
  return {
    ids,
    hasNext: paginatorHasNext(text, pid + GELBOORU_PAGE_SIZE, ids.length),
  };
}

async function fetchPostedDate(
  id: number,
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<string | null> {
  const pageUrl = buildUrl(`${GELBOORU_BASE}/index.php`, {
    page: 'post',
    s: 'view',
    id,
  });
  const { text } = await fetchText(pageUrl, { headers, signal });
  return /Posted:\s*(\d{4}-\d{2}-\d{2})\b/.exec(text)?.[1] ?? null;
}

async function firstExistingIdAtOrAfter(
  id: number,
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<number | null> {
  const { ids } = await fetchListPage(headers, `id:>=${id} sort:id:asc`, 0, signal);
  const first = ids[0];
  return first ? Number(first) : null;
}

async function latestPost(
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<{ id: number; date: string } | null> {
  const { ids } = await fetchListPage(headers, 'sort:id:desc', 0, signal);
  const first = ids[0];
  if (!first) return null;
  const id = Number(first);
  const date = await fetchPostedDate(id, headers, signal);
  return date ? { id, date } : null;
}

async function findDateStartId(
  date: string,
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<number | null> {
  const cached = dateBoundaryCache.get(date);
  if (cached && Date.now() - cached.time < GELBOORU_BOUNDARY_TTL_MS) {
    return cached.id;
  }

  const latest = await latestPost(headers, signal);
  if (!latest) return null;
  let result: number | null = null;
  if (date > latest.date) {
    result = null;
  } else {
    let low = 1;
    let high = latest.id;
    let answer: number | null = null;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const real = await firstExistingIdAtOrAfter(mid, headers, signal);
      if (real === null || real > high) {
        high = mid - 1;
        continue;
      }
      const posted = await fetchPostedDate(real, headers, signal);
      if (!posted) {
        high = real - 1;
        continue;
      }
      if (posted >= date) {
        answer = real;
        high = real - 1;
      } else {
        low = real + 1;
      }
    }
    result = answer;
  }
  dateBoundaryCache.set(date, { time: Date.now(), id: result });
  return result;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  for (let index = 0; index < items.length; index += concurrency) {
    const batch = items.slice(index, index + concurrency);
    results.push(...(await Promise.all(batch.map(mapper))));
  }
  return results;
}

export const gelbooruProvider: PicProvider = {
  key: 'gelbooru',
  name: 'Gelbooru',
  category: 2,
  referer: GELBOORU_REFERER,
  isAvailable(options: PicRequestOptions = {}) {
    const url = buildUrl(`${GELBOORU_BASE}/index.php`, {
      page: 'post',
      s: 'list',
      pid: 0,
    });
    return probeUrl(url, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        Referer: GELBOORU_REFERER,
      },
      signal: options.signal,
    });
  },
  async random(options = {}) {
    const keyword = options.keyword?.trim();
    const headers = {
      Accept: 'text/html,application/xhtml+xml',
      Referer: GELBOORU_REFERER,
    };
    let { ids } = await fetchListPage(headers, keyword || '', 0, options.signal);
    const phrase = underscoreSearchPhrase(keyword);
    if (!ids.length && phrase) {
      ({ ids } = await fetchListPage(headers, phrase, 0, options.signal));
    }
    const selectedIds = shuffled(ids).slice(0, 5);
    for (const id of selectedIds) {
      try {
        const item = await loadPostById(id, headers, options.signal);
        if (item) return item;
      } catch (error) {
        if (options.signal?.aborted) throw error;
      }
    }
    return null;
  },
  async listLatest(limit, options = {}) {
    const headers = {
      Accept: 'text/html,application/xhtml+xml',
      Referer: GELBOORU_REFERER,
    };
    const items: ProviderPic[] = [];
    const seen = new Set<string>();
    for (let page = 0; page < GELBOORU_MAX_PAGES && items.length < limit; page += 1) {
      const list = await fetchListPage(
        headers,
        'sort:id:desc',
        page * GELBOORU_PAGE_SIZE,
        options.signal,
      );
      const ids = list.ids;
      if (!ids.length) break;
      const freshIds = ids.filter((id) => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      if (freshIds.length) {
        const loaded = await mapWithConcurrency(
          freshIds,
          GELBOORU_DETAIL_CONCURRENCY,
          async (id) => {
            try {
              return await loadPostById(id, headers, options.signal);
            } catch (error) {
              if (options.signal?.aborted) throw error;
              return null;
            }
          },
        );
        for (const item of loaded) {
          if (item) items.push(item);
          if (items.length >= limit) break;
        }
      }
      if (!list.hasNext) break;
    }
    return items.slice(0, limit);
  },
  async listByDate(date, options = {}) {
    const headers = {
      Accept: 'text/html,application/xhtml+xml',
      Referer: GELBOORU_REFERER,
    };
    const minId = await findDateStartId(date, headers, options.signal);
    if (minId === null) return [];
    const nextDayStart = await findDateStartId(addDays(date, 1), headers, options.signal);
    const latest = nextDayStart === null ? await latestPost(headers, options.signal) : null;
    const maxExclusive = nextDayStart ?? (latest ? latest.id + 1 : Number.MAX_SAFE_INTEGER);
    const publishedAt = dateStringToDate(date);
    const items: ProviderPic[] = [];
    const seen = new Set<string>();

    for (let page = 0; page < GELBOORU_MAX_PAGES; page += 1) {
      const list = await fetchListPage(
        headers,
        `id:>=${minId} sort:id:asc`,
        page * GELBOORU_PAGE_SIZE,
        options.signal,
      );
      const ids = list.ids;
      if (!ids.length) break;
      const matching: string[] = [];
      let reachedEnd = false;
      for (const id of ids) {
        const numericId = Number(id);
        if (numericId < minId) continue;
        if (numericId >= maxExclusive) {
          reachedEnd = true;
          continue;
        }
        if (seen.has(id)) continue;
        seen.add(id);
        matching.push(id);
      }
      if (matching.length) {
        const loaded = await mapWithConcurrency(
          matching,
          GELBOORU_DETAIL_CONCURRENCY,
          async (id) => {
            try {
              return await loadPostById(id, headers, options.signal, publishedAt);
            } catch (error) {
              if (options.signal?.aborted) throw error;
              return null;
            }
          },
        );
        for (const item of loaded) {
          if (item) items.push(item);
        }
      }
      if (reachedEnd || !list.hasNext) break;
    }
    return items;
  },
};
