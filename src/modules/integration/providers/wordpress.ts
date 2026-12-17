import { pickRandom, randomInt } from '../../../utils/number.js';
import type {
  PicCategory,
  PicProvider,
  PicRequestOptions,
  PicSearchOptions,
  ProviderPic,
} from '../types.js';
import { fetchJson, probeUrl } from './http.js';
import {
  positiveNumber,
  readHtmlAttribute,
  resolveHttpsUrl,
  shuffled,
  stripHtml,
} from './utils.js';

export type WordPressProviderConfig = {
  key: string;
  name: string;
  category: PicCategory;
  apiUrl: string;
  baseUrl: string;
  referer: string;
  categories?: readonly number[];
  excludeCategories?: readonly number[];
  excludeTags?: readonly number[];
  titleNoise?: RegExp;
};

type WpTerm = {
  taxonomy?: string;
  name?: string;
};

type WpMedia = {
  source_url?: string;
  media_details?: {
    width?: number;
    height?: number;
  };
};

type WpPost = {
  id?: number;
  link?: string;
  title?: { rendered?: string };
  content?: { rendered?: string };
  _embedded?: {
    'wp:term'?: WpTerm[] | WpTerm[][];
    'wp:featuredmedia'?: WpMedia[];
  };
};

const IMAGE_PATH_PATTERN = /\/wp-content\/uploads\//;
const IMAGE_EXTENSION_PATTERN = /\.(?:jpe?g|png|webp|gif)$/i;

function requestHeaders(config: WordPressProviderConfig): Record<string, string> {
  return {
    Accept: 'application/json',
    Referer: config.referer,
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  };
}

function postParams(
  config: WordPressProviderConfig,
  page: number,
  keyword?: string,
): Record<string, string | number> {
  const params: Record<string, string | number> = {
    _embed: 'wp:term,wp:featuredmedia',
    per_page: 20,
    page,
  };
  if (keyword) params.search = keyword;
  if (config.categories?.length) params.categories = config.categories.join(',');
  if (config.excludeCategories?.length) {
    params.categories_exclude = config.excludeCategories.join(',');
  }
  if (config.excludeTags?.length) params.tags_exclude = config.excludeTags.join(',');
  return params;
}

function postImageUrls(post: WpPost, config: WordPressProviderConfig): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const content = post.content?.rendered;
  if (typeof content === 'string') {
    const tags = content.match(/<img\b[^>]*>/gi) ?? [];
    for (const tag of tags) {
      const raw =
        readHtmlAttribute(tag, 'data-src') ||
        readHtmlAttribute(tag, 'data-lazy-src') ||
        readHtmlAttribute(tag, 'src');
      const url = resolveHttpsUrl(raw, `${config.baseUrl}/`);
      if (!url) continue;
      const pathname = new URL(url).pathname;
      if (!IMAGE_PATH_PATTERN.test(pathname) || !IMAGE_EXTENSION_PATTERN.test(pathname)) continue;
      const width = positiveNumber(readHtmlAttribute(tag, 'width'));
      const height = positiveNumber(readHtmlAttribute(tag, 'height'));
      if (width && height && Math.max(width, height) < 500) continue;
      if (seen.has(url)) continue;
      seen.add(url);
      urls.push(url);
    }
  }

  if (!urls.length) {
    const media = post._embedded?.['wp:featuredmedia']?.[0];
    const raw = typeof media?.source_url === 'string' ? media.source_url : '';
    const url = resolveHttpsUrl(raw, `${config.baseUrl}/`);
    if (url) {
      const pathname = new URL(url).pathname;
      if (IMAGE_PATH_PATTERN.test(pathname) && IMAGE_EXTENSION_PATTERN.test(pathname)) {
        urls.push(url);
      }
    }
  }

  return urls;
}

function postTags(post: WpPost): string[] {
  const terms = post._embedded?.['wp:term'];
  if (!Array.isArray(terms)) return [];
  const tags = new Set<string>();
  for (const entry of terms) {
    const items = Array.isArray(entry) ? entry : [entry];
    for (const item of items) {
      if (!item || typeof item !== 'object' || typeof item.name !== 'string') continue;
      const name = stripHtml(item.name);
      if (name) tags.add(name);
    }
  }
  return [...tags];
}

function itemFromPost(
  post: WpPost,
  config: WordPressProviderConfig,
): ProviderPic | null {
  if (!Number.isSafeInteger(post.id) || !post.id || post.id < 1) return null;
  const images = postImageUrls(post, config);
  if (!images.length) return null;
  const url = pickRandom(images);
  if (!url) return null;

  const rawTitle = typeof post.title?.rendered === 'string' ? post.title.rendered : '';
  const title = stripHtml(rawTitle)
    .replace(config.titleNoise ?? /$^/, '')
    .trim();
  const pageUrl =
    resolveHttpsUrl(post.link, `${config.baseUrl}/`) ?? `${config.baseUrl}/?p=${post.id}`;
  const media = post._embedded?.['wp:featuredmedia']?.[0];
  const width = positiveNumber(media?.media_details?.width);
  const height = positiveNumber(media?.media_details?.height);

  return {
    id: String(post.id),
    title: title || `${config.name} #${post.id}`,
    url,
    pageUrl,
    tags: postTags(post),
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
  };
}

export async function randomWordPressPic(
  config: WordPressProviderConfig,
  options: PicSearchOptions = {},
): Promise<ProviderPic | null> {
  const headers = requestHeaders(config);
  const first = await fetchJson<unknown>(`${config.apiUrl}/posts`, {
    params: postParams(config, 1, options.keyword),
    headers,
    signal: options.signal,
  });
  if (!Array.isArray(first.data)) return null;

  let posts = first.data as WpPost[];
  const totalPages = positiveNumber(first.response.headers.get('x-wp-totalpages'));
  if (totalPages && totalPages > 1) {
    const page = randomInt(1, Math.min(Math.floor(totalPages), 1000));
    if (page > 1) {
      try {
        const randomPage = await fetchJson<unknown>(`${config.apiUrl}/posts`, {
          params: postParams(config, page, options.keyword),
          headers,
          signal: options.signal,
        });
        if (Array.isArray(randomPage.data) && randomPage.data.length) {
          posts = randomPage.data as WpPost[];
        }
      } catch {
        // Some WordPress setups report more pages than can actually be fetched.
      }
    }
  }

  for (const post of shuffled(posts)) {
    const item = itemFromPost(post, config);
    if (item) return item;
  }
  return null;
}

export function createWordPressProvider(config: WordPressProviderConfig): PicProvider {
  return {
    key: config.key,
    name: config.name,
    category: config.category,
    referer: config.referer,
    random(options = {}) {
      return randomWordPressPic(config, options);
    },
    isAvailable(options: PicRequestOptions = {}) {
      return probeUrl(`${config.apiUrl}/posts`, {
        params: { per_page: 1, _fields: 'id' },
        headers: requestHeaders(config),
        signal: options.signal,
      });
    },
  };
}
