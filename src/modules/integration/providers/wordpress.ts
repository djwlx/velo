import { pickRandom, randomInt } from '../../../utils/number.js';
import type {
  PicCategory,
  PicProvider,
  PicRequestOptions,
  PicSearchOptions,
  ProviderPic,
  ProviderPicImage,
} from '../types.js';
import {
  positiveNumber,
  readHtmlAttribute,
  resolveHttpsUrl,
  shuffled,
  stripHtml,
} from '../utils/providers.js';
import { fetchJson, probeUrl } from './http.js';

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
  /** AI 生成内容的分类与标签，始终排除。 */
  aiCategories?: readonly number[];
  aiTags?: readonly number[];
  titleNoise?: RegExp;
};

type WpTerm = {
  taxonomy?: string;
  id?: number;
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
  date?: string;
  date_gmt?: string;
  categories?: number[];
  tags?: number[];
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
  perPage = 20,
): Record<string, string | number> {
  const params: Record<string, string | number> = {
    _embed: 'wp:term,wp:featuredmedia',
    per_page: perPage,
    page,
  };
  if (keyword) params.search = keyword;
  if (config.categories?.length) params.categories = config.categories.join(',');
  const excludedCategories = [...(config.excludeCategories ?? []), ...(config.aiCategories ?? [])];
  if (excludedCategories.length) params.categories_exclude = excludedCategories.join(',');
  const excludedTags = [...(config.excludeTags ?? []), ...(config.aiTags ?? [])];
  if (excludedTags.length) params.tags_exclude = excludedTags.join(',');
  return params;
}

function allowedImageUrl(url: string, config: WordPressProviderConfig): boolean {
  try {
    const pathname = new URL(url).pathname;
    if (!IMAGE_EXTENSION_PATTERN.test(pathname)) return false;
    // Hentai-Park 中除 PixiBB 外仍要求图片位于 WordPress 上传目录；
    // 图片允许使用独立 CDN 域名，不再限制必须与站点同域。
    if (config.key !== 'pixibb' && !IMAGE_PATH_PATTERN.test(pathname)) return false;
    return true;
  } catch {
    return false;
  }
}

function pushImage(
  images: ProviderPicImage[],
  seen: Set<string>,
  raw: string,
  config: WordPressProviderConfig,
  width?: number,
  height?: number,
): void {
  const url = resolveHttpsUrl(raw, `${config.baseUrl}/`);
  if (!url || !allowedImageUrl(url, config) || seen.has(url)) return;
  seen.add(url);
  images.push({
    url,
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
  });
}

function postImages(post: WpPost, config: WordPressProviderConfig): ProviderPicImage[] {
  const images: ProviderPicImage[] = [];
  const seen = new Set<string>();
  const content = post.content?.rendered;
  if (typeof content === 'string') {
    const tags = content.match(/<img\b[^>]*>/gi) ?? [];
    for (const tag of tags) {
      const raw =
        readHtmlAttribute(tag, 'data-src') ||
        readHtmlAttribute(tag, 'data-lazy-src') ||
        readHtmlAttribute(tag, 'src');
      const width = positiveNumber(readHtmlAttribute(tag, 'width'));
      const height = positiveNumber(readHtmlAttribute(tag, 'height'));
      if (width && height && Math.max(width, height) < 500) continue;
      pushImage(images, seen, raw, config, width, height);
    }
  }

  if (!images.length) {
    const media = post._embedded?.['wp:featuredmedia']?.[0];
    const raw = typeof media?.source_url === 'string' ? media.source_url : '';
    const width = positiveNumber(media?.media_details?.width);
    const height = positiveNumber(media?.media_details?.height);
    pushImage(images, seen, raw, config, width, height);
  }

  return images;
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

function parsePostDate(post: WpPost): Date | undefined {
  const raw = post.date_gmt ? `${post.date_gmt}Z` : post.date;
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function postAllowed(post: WpPost, config: WordPressProviderConfig): boolean {
  const categories = post.categories ?? [];
  const tags = post.tags ?? [];
  const blockedCategories = [...(config.excludeCategories ?? []), ...(config.aiCategories ?? [])];
  const blockedTags = [...(config.excludeTags ?? []), ...(config.aiTags ?? [])];
  if (categories.some((id) => blockedCategories.includes(id))) return false;
  if (tags.some((id) => blockedTags.includes(id))) return false;
  if (config.categories?.length && !categories.some((id) => config.categories?.includes(id))) {
    return false;
  }
  return true;
}

function itemFromPost(post: WpPost, config: WordPressProviderConfig): ProviderPic | null {
  if (!Number.isSafeInteger(post.id) || !post.id || post.id < 1) return null;
  if (!postAllowed(post, config)) return null;
  const images = postImages(post, config);
  if (!images.length) return null;
  const selected = pickRandom(images);
  if (!selected) return null;

  const rawTitle = typeof post.title?.rendered === 'string' ? post.title.rendered : '';
  const title = stripHtml(rawTitle)
    .replace(config.titleNoise ?? /$^/, '')
    .trim();
  const pageUrl =
    resolveHttpsUrl(post.link, `${config.baseUrl}/`) ?? `${config.baseUrl}/?p=${post.id}`;
  const media = post._embedded?.['wp:featuredmedia']?.[0];
  const width = selected.width ?? positiveNumber(media?.media_details?.width);
  const height = selected.height ?? positiveNumber(media?.media_details?.height);
  const publishedAt = parsePostDate(post);

  return {
    id: String(post.id),
    title: title || `${config.name} #${post.id}`,
    url: selected.url,
    pageUrl,
    tags: postTags(post),
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    ...(publishedAt ? { publishedAt } : {}),
    images,
  };
}

async function randomWordPressPic(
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

async function listWordPressPicsByDate(
  config: WordPressProviderConfig,
  date: string,
  options: PicRequestOptions = {},
): Promise<ProviderPic[]> {
  const headers = requestHeaders(config);
  const items: ProviderPic[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const { data, response } = await fetchJson<unknown>(`${config.apiUrl}/posts`, {
      params: {
        ...postParams(config, page, undefined, 100),
        after: `${date}T00:00:00`,
        before: `${date}T23:59:59`,
        orderby: 'date',
        order: 'desc',
      },
      headers,
      signal: options.signal,
    });
    if (!Array.isArray(data)) break;
    const posts = data as WpPost[];
    for (const post of posts) {
      const item = itemFromPost(post, config);
      if (item) items.push(item);
    }
    const reportedPages = positiveNumber(response.headers.get('x-wp-totalpages'));
    totalPages = reportedPages ? Math.min(Math.floor(reportedPages), 100) : 1;
    if (posts.length < 100) break;
    page += 1;
  } while (page <= totalPages);
  return items;
}

async function listWordPressLatest(
  config: WordPressProviderConfig,
  limit: number,
  options: PicRequestOptions = {},
): Promise<ProviderPic[]> {
  const headers = requestHeaders(config);
  const items: ProviderPic[] = [];
  const seen = new Set<string>();
  const perPage = Math.max(1, Math.min(100, limit));

  for (let page = 1; page <= 100 && items.length < limit; page += 1) {
    const { data, response } = await fetchJson<unknown>(`${config.apiUrl}/posts`, {
      params: {
        ...postParams(config, page, undefined, perPage),
        orderby: 'date',
        order: 'desc',
      },
      headers,
      signal: options.signal,
    });
    if (!Array.isArray(data)) break;
    const posts = data as WpPost[];
    for (const post of posts) {
      const item = itemFromPost(post, config);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
      if (items.length >= limit) break;
    }
    const reportedPages = positiveNumber(response.headers.get('x-wp-totalpages'));
    if (posts.length < perPage) break;
    if (reportedPages && page >= Math.min(Math.floor(reportedPages), 100)) break;
  }

  return items.slice(0, limit);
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
    listByDate(date, options = {}) {
      return listWordPressPicsByDate(config, date, options);
    },
    listLatest(limit, options = {}) {
      return listWordPressLatest(config, limit, options);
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
