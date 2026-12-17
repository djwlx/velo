import { pickRandom } from '../../../utils/number.js';
import type {
  PicProvider,
  PicRequestOptions,
  PicSearchOptions,
  ProviderPic,
} from '../types.js';
import { fetchJson, fetchText, probeUrl } from './http.js';
import {
  readHtmlAttribute,
  resolveHttpsUrl,
  shuffled,
  stripHtml,
} from './utils.js';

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
    const href = readHtmlAttribute(tag, 'href');
    const url = resolveHttpsUrl(href, `${PORN_PICS_BASE}/`, ['pornpics.com']);
    if (!url) continue;
    const id = GALLERY_ID_PATTERN.exec(new URL(url).pathname)?.[1];
    if (!id || galleries.has(id)) continue;
    const rawTitle = readHtmlAttribute(tag, 'title');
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
    return data
      .map(parseGalleryItem)
      .filter((gallery): gallery is Gallery => Boolean(gallery));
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

export const pornpicsProvider: PicProvider = {
  key: 'pornpics',
  name: 'PornPics',
  category: 1,
  referer: PORN_PICS_REFERER,
  isAvailable(options: PicRequestOptions = {}) {
    return probeUrl(`${PORN_PICS_BASE}/popular/`, {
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
        const images = parseGalleryImages(html);
        const url = pickRandom(images);
        if (!url) continue;
        const title = extractGalleryTitle(html) || gallery.title;
        const item: ProviderPic = {
          id: gallery.id,
          title,
          url,
          pageUrl: gallery.url,
          tags: [],
        };
        return item;
      } catch (error) {
        if (options.signal?.aborted) throw error;
      }
    }
    return null;
  },
};

/** 从 PornPics 随机获取一张图片。 */
export function randomPic(options: PicSearchOptions = {}): Promise<ProviderPic | null> {
  return pornpicsProvider.random(options);
}

/** 检查 PornPics 是否可用。 */
export function isAvailable(options: PicRequestOptions = {}): Promise<boolean> {
  return pornpicsProvider.isAvailable(options);
}
