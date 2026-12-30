import { pickRandom } from '../../../utils/number.js';
import type { PicProvider, PicRequestOptions, ProviderPic } from '../types.js';
import { dateStringToDate, todayDateString } from '../utils/cache-dates.js';
import { readHtmlAttribute, resolveHttpsUrl, shuffled, stripHtml } from '../utils/providers.js';
import { fetchJson, fetchText, probeUrl } from './http.js';

const PORN_PICS_BASE = 'https://www.pornpics.com';
const PORN_PICS_REFERER = 'https://www.pornpics.com/';

type PornPicsListItem = {
  g_url?: string;
  t_url_460?: string;
  t_url?: string;
  desc?: string;
  outLink?: unknown;
};

type Gallery = {
  id: string;
  url: string;
  title: string;
  cover?: string;
};

const GALLERY_ID_PATTERN = /\/(?:[a-z]{2}\/)?galleries\/([a-z0-9-]+-\d{1,12})\/?$/i;

function parseGalleryItem(value: unknown): Gallery | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as PornPicsListItem;
  if (item.outLink) return null;
  const rawUrl = typeof item.g_url === 'string' ? item.g_url : '';
  const url = resolveHttpsUrl(rawUrl, `${PORN_PICS_BASE}/`, ['pornpics.com']);
  if (!url) return null;
  const id = GALLERY_ID_PATTERN.exec(new URL(url).pathname)?.[1];
  if (!id) return null;
  const title =
    stripHtml(typeof item.desc === 'string' ? item.desc : '') ||
    id.replace(/-\d+$/, '').replace(/-/g, ' ');
  const cover = resolveHttpsUrl(item.t_url_460 || item.t_url, `${PORN_PICS_BASE}/`);
  return { id, url, title, ...(cover ? { cover } : {}) };
}

function parseHtmlGalleries(html: string): Gallery[] {
  const galleries = new Map<string, Gallery>();
  const anchorPattern = /<a\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorPattern.exec(html))) {
    const tag = match[0];
    if (!/\bdata-gid\s*=/i.test(tag) && !GALLERY_ID_PATTERN.test(readHtmlAttribute(tag, 'href'))) {
      continue;
    }
    const href = readHtmlAttribute(tag, 'href');
    const url = resolveHttpsUrl(href, `${PORN_PICS_BASE}/`, ['pornpics.com']);
    if (!url) continue;
    const id = GALLERY_ID_PATTERN.exec(new URL(url).pathname)?.[1];
    if (!id || galleries.has(id)) continue;
    const rawTitle =
      readHtmlAttribute(tag, 'title') ||
      readHtmlAttribute(tag, 'data-title') ||
      readHtmlAttribute(tag, 'aria-label');
    galleries.set(id, {
      id,
      url: `${PORN_PICS_BASE}/galleries/${id}/`,
      title: stripHtml(rawTitle) || id.replace(/-\d+$/, '').replace(/-/g, ' '),
    });
  }
  return [...galleries.values()];
}

async function listGalleries(
  keyword: string | undefined,
  signal?: AbortSignal,
  route = '/rating/',
): Promise<Gallery[]> {
  const headers = {
    Accept: 'application/json,text/html',
    Referer: PORN_PICS_REFERER,
  };
  if (keyword) {
    const { data } = await fetchJson<unknown>(`${PORN_PICS_BASE}/search/srch.php`, {
      params: {
        q: keyword,
        offset: 0,
        limit: 20,
        lang: 'en',
      },
      headers,
      signal,
    });
    if (!Array.isArray(data)) return [];
    return data.map(parseGalleryItem).filter((gallery): gallery is Gallery => Boolean(gallery));
  }

  // 与 Hentai-Park 一致优先使用列表页的 HTML 卡片，命中后无需再请求热门接口。
  try {
    const { text: listHtml } = await fetchText(`${PORN_PICS_BASE}${route}`, {
      headers: { Accept: 'text/html,application/xhtml+xml', Referer: PORN_PICS_REFERER },
      signal,
    });
    const listingGalleries = parseHtmlGalleries(listHtml);
    if (listingGalleries.length) return listingGalleries;
  } catch (error) {
    if (signal?.aborted) throw error;
  }

  const { text: html } = await fetchText(`${PORN_PICS_BASE}/popular/`, {
    headers,
    signal,
  });
  const categoryId = /var\s+P_CID\s*=\s*["'](\d+)["']/i.exec(html)?.[1];
  const period = /var\s+PP_PERIOD\s*=\s*["'](\d+)["']/i.exec(html)?.[1];
  if (categoryId && period) {
    try {
      const { data } = await fetchJson<unknown>(`${PORN_PICS_BASE}/popular/api/galleries/list/`, {
        params: {
          category_id: categoryId,
          period,
          lang: 'en',
          orientation: '3',
          offset: 0,
          limit: 20,
        },
        headers,
        signal,
      });
      if (Array.isArray(data)) {
        const galleries = data
          .map(parseGalleryItem)
          .filter((gallery): gallery is Gallery => Boolean(gallery));
        if (galleries.length) return galleries;
      }
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  return parseHtmlGalleries(html);
}

function parseGalleryImages(html: string): string[] {
  const images: string[] = [];
  const seen = new Set<string>();
  const anchorPattern = /<a\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorPattern.exec(html))) {
    const tag = match[0];
    if (!/\bdata-tid\s*=/i.test(tag)) continue;
    const href = readHtmlAttribute(tag, 'href');
    const url = resolveHttpsUrl(href, `${PORN_PICS_BASE}/`);
    if (!url) continue;
    const pathname = new URL(url).pathname;
    if (GALLERY_ID_PATTERN.test(pathname)) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    images.push(url);
  }

  if (!images.length) {
    const imagePattern = /<img\b[^>]*>/gi;
    while ((match = imagePattern.exec(html))) {
      const tag = match[0];
      const raw = readHtmlAttribute(tag, 'data-src') || readHtmlAttribute(tag, 'src');
      const url = resolveHttpsUrl(raw, `${PORN_PICS_BASE}/`);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      images.push(url);
    }
  }
  return images;
}

function extractGalleryTitle(html: string): string {
  const raw = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? '';
  return stripHtml(raw);
}

const GALLERY_TAGS_BLOCK_PATTERN =
  /<div\b[^>]*class=["'][^"']*\bgallery-info__item\b[^"']*\btags\b[^"']*["'][^>]*>[\s\S]*?<\/div>\s*<\/div>/gi;

function extractGalleryTags(html: string): string[] {
  const blocks = html.match(GALLERY_TAGS_BLOCK_PATTERN);
  if (!blocks?.length) return [];
  const tags = new Set<string>();
  for (const block of blocks) {
    const linkPattern = /<a\b[^>]*>([\s\S]*?)<\/a>/gi;
    let match: RegExpExecArray | null;
    while ((match = linkPattern.exec(block))) {
      const name = stripHtml(match[1] ?? '');
      if (name && name.length <= 100) tags.add(name);
    }
  }
  return [...tags];
}

async function listLatestGalleries(limit: number, signal?: AbortSignal): Promise<Gallery[]> {
  const headers = {
    Accept: 'text/html,application/xhtml+xml',
    Referer: PORN_PICS_REFERER,
  };
  const { text: firstHtml } = await fetchText(`${PORN_PICS_BASE}/recent/`, {
    headers,
    signal,
  });
  const galleries: Gallery[] = [];
  const seen = new Set<string>();
  const add = (list: Gallery[]) => {
    for (const gallery of list) {
      if (seen.has(gallery.id)) continue;
      seen.add(gallery.id);
      galleries.push(gallery);
    }
  };
  add(parseHtmlGalleries(firstHtml));

  const categoryId = /var\s+P_CID\s*=\s*["'](\d+)["']/i.exec(firstHtml)?.[1];
  const period = /var\s+PP_PERIOD\s*=\s*["'](\d+)["']/i.exec(firstHtml)?.[1];
  if (categoryId && period) {
    const pageSize = 20;
    for (
      let offset = 0;
      galleries.length < limit && offset < Math.max(limit * 2, 20);
      offset += pageSize
    ) {
      const { data } = await fetchJson<unknown>(`${PORN_PICS_BASE}/popular/api/galleries/list/`, {
        params: {
          category_id: categoryId,
          period,
          lang: 'en',
          orientation: '3',
          offset,
          limit: pageSize,
        },
        headers,
        signal,
      });
      if (!Array.isArray(data) || !data.length) break;
      const parsed = data
        .map(parseGalleryItem)
        .filter((gallery): gallery is Gallery => Boolean(gallery));
      add(parsed);
      if (data.length < pageSize) break;
    }
  }

  if (!galleries.length) {
    add(await listGalleries(undefined, signal, '/recent/'));
  }
  return galleries.slice(0, limit);
}

export const pornpicsProvider: PicProvider = {
  key: 'pornpics',
  name: 'PornPics',
  category: 1,
  referer: PORN_PICS_REFERER,
  isAvailable(options: PicRequestOptions = {}) {
    return probeUrl(`${PORN_PICS_BASE}/rating/`, {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        Referer: PORN_PICS_REFERER,
      },
      signal: options.signal,
    });
  },
  async random(options = {}) {
    const keyword = options.keyword?.trim();
    const galleries = shuffled(await listGalleries(keyword, options.signal)).slice(0, 3);
    for (const gallery of galleries) {
      try {
        const { text: html } = await fetchText(gallery.url, {
          headers: {
            Accept: 'text/html,application/xhtml+xml',
            Referer: PORN_PICS_REFERER,
          },
          signal: options.signal,
        });
        const urls = parseGalleryImages(html);
        const url = pickRandom(urls);
        if (!url) continue;
        const title = extractGalleryTitle(html) || gallery.title;
        const item: ProviderPic = {
          id: gallery.id,
          title,
          url,
          pageUrl: gallery.url,
          tags: extractGalleryTags(html),
          images: urls.map((imageUrl) => ({ url: imageUrl })),
        };
        return item;
      } catch (error) {
        if (options.signal?.aborted) throw error;
      }
    }
    return null;
  },
  async listLatest(limit, options = {}) {
    const galleries = await listLatestGalleries(limit, options.signal);
    const items: ProviderPic[] = [];
    const publishedAt = dateStringToDate(todayDateString());
    for (const gallery of galleries) {
      if (items.length >= limit) break;
      try {
        const { text: html } = await fetchText(gallery.url, {
          headers: {
            Accept: 'text/html,application/xhtml+xml',
            Referer: PORN_PICS_REFERER,
          },
          signal: options.signal,
        });
        const urls = parseGalleryImages(html);
        if (!urls.length) continue;
        items.push({
          id: gallery.id,
          title: extractGalleryTitle(html) || gallery.title,
          url: urls[0] as string,
          pageUrl: gallery.url,
          tags: extractGalleryTags(html),
          publishedAt,
          images: urls.map((imageUrl) => ({ url: imageUrl })),
        });
      } catch (error) {
        if (options.signal?.aborted) throw error;
      }
    }
    return items;
  },
  async listByDate(date, options = {}) {
    // PornPics 页面未提供发布日期，只能按最新列表页缓存当天数据。
    if (date !== todayDateString()) return [];
    const galleries = (await listGalleries(undefined, options.signal, '/recent/')).slice(0, 12);
    const items: ProviderPic[] = [];
    const publishedAt = dateStringToDate(date);
    for (const gallery of galleries) {
      try {
        const { text: html } = await fetchText(gallery.url, {
          headers: {
            Accept: 'text/html,application/xhtml+xml',
            Referer: PORN_PICS_REFERER,
          },
          signal: options.signal,
        });
        const urls = parseGalleryImages(html);
        if (!urls.length) continue;
        items.push({
          id: gallery.id,
          title: extractGalleryTitle(html) || gallery.title,
          url: urls[0] as string,
          pageUrl: gallery.url,
          tags: extractGalleryTags(html),
          publishedAt,
          images: urls.map((imageUrl) => ({ url: imageUrl })),
        });
      } catch (error) {
        if (options.signal?.aborted) throw error;
      }
    }
    return items;
  },
};
