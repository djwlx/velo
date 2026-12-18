import type {
  PicProvider,
  PicRequestOptions,
  PicSearchOptions,
  ProviderPic,
} from '../types.js';
import { dateStringToDate } from '../cache-dates.js';
import { buildUrl, fetchText, probeUrl } from './http.js';
import {
  readHtmlAttribute,
  resolveHttpsUrl,
  shuffled,
  stripHtml,
} from './utils.js';

const GELBOORU_BASE = 'https://gelbooru.com';
const GELBOORU_REFERER = 'https://gelbooru.com/';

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
    const listUrl = buildUrl(`${GELBOORU_BASE}/index.php`, {
      page: 'post',
      s: 'list',
      tags: keyword || undefined,
      pid: 0,
    });
    const { text: listHtml } = await fetchText(listUrl, {
      headers,
      signal: options.signal,
    });
    const ids = shuffled(extractPostIds(listHtml)).slice(0, 5);
    for (const id of ids) {
      try {
        const item = await loadPostById(id, headers, options.signal);
        if (item) return item;
      } catch (error) {
        if (options.signal?.aborted) throw error;
      }
    }
    return null;
  },
  async listByDate(date, options = {}) {
    const headers = {
      Accept: 'text/html,application/xhtml+xml',
      Referer: GELBOORU_REFERER,
    };
    const items: ProviderPic[] = [];
    const seen = new Set<string>();
    const publishedAt = dateStringToDate(date);
    for (let page = 0; page < 200; page += 1) {
      const listUrl = buildUrl(`${GELBOORU_BASE}/index.php`, {
        page: 'post',
        s: 'list',
        tags: `date:${date}`,
        pid: page * 42,
      });
      const { text: listHtml } = await fetchText(listUrl, {
        headers,
        signal: options.signal,
      });
      const ids = extractPostIds(listHtml);
      let added = 0;
      for (const id of ids) {
        if (seen.has(id)) continue;
        seen.add(id);
        added += 1;
        const item = await loadPostById(id, headers, options.signal, publishedAt);
        if (item) items.push(item);
      }
      if (!ids.length || added === 0 || ids.length < 42) break;
    }
    return items;
  },
};

/** 从 Gelbooru 随机获取一张图片。 */
export function randomPic(options: PicSearchOptions = {}): Promise<ProviderPic | null> {
  return gelbooruProvider.random(options);
}

/** 检查 Gelbooru 是否可用。 */
export function isAvailable(options: PicRequestOptions = {}): Promise<boolean> {
  return gelbooruProvider.isAvailable(options);
}
