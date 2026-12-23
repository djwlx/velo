import { randomInt } from '../../../utils/number.js';
import type {
  PicProvider,
  PicRequestOptions,
  PicSearchOptions,
  ProviderPic,
  ProviderPicImage,
} from '../types.js';
import { dateStringToDate, todayDateString } from '../utils/cache-dates.js';
import {
  decodeHtmlEntities,
  positiveNumber,
  readHtmlAttribute,
  resolveHttpsUrl,
  shuffled,
  stripHtml,
} from '../utils/providers.js';
import { probeUrl } from './http.js';

// 与 Hentai-Park 最新的 PixiBB 适配保持一致：WP REST API 已被 Cloudflare 拦截，
// 改为读取 hub 的 HTML 列表与 sexy/cosplay 子站的图集详情页。
const PIXI_HUB_BASE = 'https://hub.pixibb.com';
const PIXI_CONTENT_ORIGIN = 'https://sexy.pixibb.com';
const PIXI_COSPLAY_ORIGIN = 'https://cosplay.pixibb.com';
const PIXI_REFERER = 'https://hub.pixibb.com/';
const PIXI_ALLOWED_CATEGORIES = new Set([10, 112]);
const PIXI_EXCLUDED_CATEGORIES = new Set([24, 74, 119, 209]);
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);
const TITLE_NOISE = /\s*\(\d+ photos?(?: \+ \d+ videos?)?\)|\s*\bSexy (?:Cosplay|Girls?)\s*$/gi;
const RESERVED_SLUGS = new Set(['albums', 'home1', 'home2', 'tag', 'category', 'page']);

const CATEGORY_SLUGS: Record<string, number> = {
  cosplay: 10,
  'sexy-girls': 112,
  anime: 74,
  'toon-girls': 209,
  'ai-lookbook': 24,
  'almost-real': 119,
};

type PixiPost = {
  id: string;
  seriesId: string;
  origin: string;
  title: string;
  pageUrl: string;
  tags: string[];
  images: ProviderPicImage[];
  publishedAt?: Date;
};

type PixiCardEntry = {
  slug: string;
  date?: string;
};

const MONTHS: Record<string, string> = {
  Jan: '01',
  Feb: '02',
  Mar: '03',
  Apr: '04',
  May: '05',
  Jun: '06',
  Jul: '07',
  Aug: '08',
  Sep: '09',
  Oct: '10',
  Nov: '11',
  Dec: '12',
};

function parseCardDate(value: string): string | undefined {
  const match = /^([A-Z][a-z]{2})\s+(\d{1,2}),\s*(\d{4})$/.exec(value.trim());
  if (!match) return undefined;
  const month = MONTHS[match[1] ?? ''];
  if (!month) return undefined;
  const day = String(Number(match[2])).padStart(2, '0');
  return `${match[3]}-${month}-${day}`;
}

const PIXI_PAGE_CACHE_TTL_MS = 10 * 60 * 1000;
const pixiPageCache = new Map<
  number,
  { time: number; entries: PixiCardEntry[]; maxPage: number }
>();

async function fetchAlbumPage(
  page: number,
  signal?: AbortSignal,
): Promise<{ entries: PixiCardEntry[]; maxPage: number } | null> {
  const cached = pixiPageCache.get(page);
  if (cached && Date.now() - cached.time < PIXI_PAGE_CACHE_TTL_MS) {
    return { entries: cached.entries, maxPage: cached.maxPage };
  }
  const pageUrl = page === 1 ? `${PIXI_HUB_BASE}/albums/` : `${PIXI_HUB_BASE}/albums/page/${page}/`;
  const response = await fetch(pageUrl, { headers: requestHeaders(), signal });
  if (!response.ok) return null;
  const html = await response.text();
  const entries = extractCardEntries(html, pageUrl);
  let maxPage = page;
  if (page === 1) {
    const pageNumberPattern = /<a\b[^>]*class\s*=\s*["'][^"']*\bpage-numbers\b[^"']*["'][^>]*>/gi;
    const pageNumbers = [...html.matchAll(pageNumberPattern)].map((match) => {
      const href = readHtmlAttribute(match[0], 'href');
      try {
        const pathname = new URL(decodeHtmlEntities(href), pageUrl).pathname;
        return Number(/\/page\/(\d+)\/?$/.exec(pathname)?.[1]) || 1;
      } catch {
        return 1;
      }
    });
    maxPage = Math.max(1, ...pageNumbers);
  }
  const result = { entries, maxPage };
  pixiPageCache.set(page, { ...result, time: Date.now() });
  return result;
}

function requestHeaders(): Record<string, string> {
  return {
    Accept: 'text/html,application/xhtml+xml',
    Referer: PIXI_REFERER,
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  };
}

function validSlug(value: string): boolean {
  if (!value || value.length > 240) return false;
  try {
    const decoded = decodeURIComponent(value);
    return /^[\p{L}\p{N}_-]+$/u.test(decoded);
  } catch {
    return false;
  }
}

function workSlugFromHref(raw: string | undefined, base: string): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(decodeHtmlEntities(value), base);
    if (url.origin !== PIXI_CONTENT_ORIGIN && url.origin !== PIXI_COSPLAY_ORIGIN) {
      return null;
    }
    if (url.username || url.password) return null;
    const match = /^\/([^/]+)\/?$/.exec(url.pathname);
    const slug = match?.[1] ?? '';
    if (!validSlug(slug) || RESERVED_SLUGS.has(slug.toLowerCase())) return null;
    return `${url.hostname}/${slug}`;
  } catch {
    return null;
  }
}

function extractCardEntries(html: string, base: string): PixiCardEntry[] {
  const entries = new Map<string, PixiCardEntry>();
  const titleBlockPattern =
    /<h2\b[^>]*class\s*=\s*["'][^"']*\bpost-title\b[^"']*["'][^>]*>([\s\S]*?)<\/h2>/gi;
  let match: RegExpExecArray | null;
  while ((match = titleBlockPattern.exec(html))) {
    const anchor = /<a\b[^>]*>/i.exec(match[1] ?? '')?.[0] ?? '';
    const slug = workSlugFromHref(readHtmlAttribute(anchor, 'href'), base);
    if (!slug || entries.has(slug)) continue;
    const segment = html.slice(match.index, match.index + 2600);
    const dateText = /fa-calendar-alt[^>]*><\/i>([^<]+)/i.exec(segment)?.[1] ?? '';
    const date = parseCardDate(decodeHtmlEntities(dateText));
    entries.set(slug, { slug, ...(date ? { date } : {}) });
  }

  if (!entries.size) {
    const anchorPattern = /<a\b[^>]*>/gi;
    while ((match = anchorPattern.exec(html))) {
      const slug = workSlugFromHref(readHtmlAttribute(match[0], 'href'), base);
      if (slug && !entries.has(slug)) entries.set(slug, { slug });
    }
  }
  return [...entries.values()];
}

function extractCardSlugs(html: string, base: string): string[] {
  return extractCardEntries(html, base).map((entry) => entry.slug);
}

function extractDivByClass(html: string, className: string): string {
  const openTag = new RegExp(
    `<div\\b[^>]*\\bclass\\s*=\\s*["'][^"']*\\b${className}\\b[^"']*["'][^>]*>`,
    'i',
  ).exec(html);
  if (!openTag) return '';
  const start = openTag.index + openTag[0].length;
  let depth = 1;
  const tagPattern = /<\/?div\b[^>]*>/gi;
  tagPattern.lastIndex = start;
  let match: RegExpExecArray | null;
  while ((match = tagPattern.exec(html))) {
    if (match[0].startsWith('</')) depth -= 1;
    else depth += 1;
    if (depth === 0) return html.slice(start, match.index);
  }
  return html.slice(start);
}

function extractImages(contentHtml: string, base: string): ProviderPicImage[] {
  const images: ProviderPicImage[] = [];
  const seen = new Set<string>();
  const imagePattern = /<img\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = imagePattern.exec(contentHtml))) {
    const tag = match[0];
    const raw = readHtmlAttribute(tag, 'data-src') || readHtmlAttribute(tag, 'src');
    const url = resolveHttpsUrl(raw, base);
    if (!url) continue;
    try {
      const pathname = new URL(url).pathname;
      const extension = pathname.split('.').pop()?.toLowerCase() ?? '';
      if (!IMAGE_EXTENSIONS.has(extension)) continue;
    } catch {
      continue;
    }
    const width = positiveNumber(readHtmlAttribute(tag, 'width'));
    const height = positiveNumber(readHtmlAttribute(tag, 'height'));
    if (width && height && Math.max(width, height) < 500) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    images.push({
      url,
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
    });
  }
  return images;
}

function extractTags(
  articleHtml: string,
  classTokens: readonly string[],
): { tags: string[]; tagSlugs: string[] } {
  const tags = new Set<string>();
  const tagSlugs = new Set<string>();
  const anchorPattern = /<a\b[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorPattern.exec(articleHtml))) {
    const tag = /<a\b[^>]*>/i.exec(match[0])?.[0] ?? '';
    const href = readHtmlAttribute(tag, 'href');
    let url: URL;
    try {
      url = new URL(decodeHtmlEntities(href), PIXI_REFERER);
    } catch {
      continue;
    }
    const slugMatch = /^\/tag\/([^/]+)\/?$/.exec(url.pathname);
    if (!slugMatch) continue;
    const slug = slugMatch[1]?.toLowerCase() ?? '';
    if (slug) tagSlugs.add(slug);
    const name = stripHtml(match[1] ?? '');
    if (name && name.length <= 100) tags.add(name);
  }
  for (const token of classTokens) {
    if (!token.startsWith('tag-')) continue;
    const slug = token.slice(4);
    if (!slug) continue;
    tagSlugs.add(slug);
    if (tags.size === 0) tags.add(slug.replace(/-/g, ' '));
  }
  return { tags: [...tags], tagSlugs: [...tagSlugs] };
}

function postAllowed(classTokens: readonly string[], origin: string, tagSlugs: readonly string[]) {
  const categories = new Set<number>();
  for (const token of classTokens) {
    if (!token.startsWith('category-')) continue;
    const id = CATEGORY_SLUGS[token.slice('category-'.length)];
    if (id !== undefined) categories.add(id);
  }
  if (!categories.size) {
    categories.add(origin === PIXI_COSPLAY_ORIGIN ? 10 : 112);
  }
  for (const id of categories) {
    if (PIXI_EXCLUDED_CATEGORIES.has(id)) return false;
  }
  if (![...categories].some((id) => PIXI_ALLOWED_CATEGORIES.has(id))) return false;
  return !tagSlugs.some((slug) => /(?:^|-)ai(?:$|-)|aigirl|ai-enhanced/.test(slug));
}

async function loadPost(slug: string, signal?: AbortSignal): Promise<PixiPost | null> {
  const originHost = slug.startsWith('cosplay.')
    ? 'https://cosplay.pixibb.com'
    : PIXI_CONTENT_ORIGIN;
  const pageUrl = `${originHost}/${slug.slice(slug.indexOf('/') + 1)}/`;
  let html: string;
  try {
    const response = await fetch(pageUrl, {
      headers: requestHeaders(),
      signal,
    });
    if (response.status === 404 || response.status === 410) return null;
    if (!response.ok) return null;
    html = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }

  const articleMatch = /<article\b[^>]*\bid\s*=\s*["']post-([1-9]\d{0,14})["'][^>]*>/i.exec(html);
  if (!articleMatch) return null;
  const articleStart = articleMatch.index + articleMatch[0].length;
  const articleEnd = html.indexOf('</article>', articleStart);
  const articleHtml =
    articleEnd === -1 ? html.slice(articleStart) : html.slice(articleStart, articleEnd);
  const articleTag = articleMatch[0];
  const classTokens = readHtmlAttribute(articleTag, 'class')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const canonicalTag = /<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*>/i.exec(html)?.[0];
  const canonical =
    resolveHttpsUrl(canonicalTag ? readHtmlAttribute(canonicalTag, 'href') : undefined, pageUrl) ??
    pageUrl;
  let canonicalOrigin = originHost;
  try {
    canonicalOrigin = new URL(canonical).origin;
    if (canonicalOrigin !== PIXI_CONTENT_ORIGIN && canonicalOrigin !== PIXI_COSPLAY_ORIGIN) {
      canonicalOrigin = originHost;
    }
  } catch {
    canonicalOrigin = originHost;
  }

  const content = extractDivByClass(articleHtml, 'entry-content');
  if (!content) return null;
  const images = extractImages(content, canonical);
  if (!images.length) return null;

  const { tags, tagSlugs } = extractTags(articleHtml, classTokens);
  if (!postAllowed(classTokens, canonicalOrigin, tagSlugs)) return null;

  const headingTag = /<h1\b[^>]*>[\s\S]*?<\/h1>/i.exec(articleHtml)?.[0] ?? '';
  const heading = stripHtml(headingTag.replace(/^<h1\b[^>]*>|<\/h1>$/gi, ''));
  const fallbackTitle = slug.slice(slug.indexOf('/') + 1).replace(/-/g, ' ');
  const title = (heading || fallbackTitle).replace(TITLE_NOISE, '').trim() || fallbackTitle;
  const postId = articleMatch[1];
  const seriesId = canonicalOrigin === PIXI_COSPLAY_ORIGIN ? `cosplay-${postId}` : postId;
  const publishedMeta = /<meta\b[^>]*property\s*=\s*["']article:published_time["'][^>]*>/i.exec(
    html,
  )?.[0];
  const publishedRaw = publishedMeta ? readHtmlAttribute(publishedMeta, 'content') : '';
  const publishedDate = publishedRaw ? new Date(publishedRaw) : null;
  const publishedAt =
    publishedDate && !Number.isNaN(publishedDate.getTime()) ? publishedDate : undefined;

  return {
    id: postId,
    seriesId,
    origin: canonicalOrigin,
    title,
    pageUrl: canonical,
    tags,
    images,
    ...(publishedAt ? { publishedAt } : {}),
  };
}

async function pickPost(slugs: readonly string[], signal?: AbortSignal): Promise<PixiPost | null> {
  for (const slug of shuffled(slugs).slice(0, 12)) {
    const post = await loadPost(slug, signal);
    if (post) return post;
  }
  return null;
}

export const pixibbProvider: PicProvider = {
  key: 'pixibb',
  name: 'PixiBB',
  category: 1,
  referer: PIXI_REFERER,
  isAvailable(options: PicRequestOptions = {}) {
    return probeUrl(`${PIXI_HUB_BASE}/albums/`, {
      headers: requestHeaders(),
      signal: options.signal,
    });
  },
  async random(options: PicSearchOptions = {}) {
    const keyword = options.keyword?.trim();
    const headers = requestHeaders();

    let html: string;
    let pageUrl: string;
    if (keyword) {
      pageUrl = `${PIXI_HUB_BASE}/?s=${encodeURIComponent(keyword)}`;
      const response = await fetch(pageUrl, { headers, signal: options.signal });
      if (!response.ok) return null;
      html = await response.text();
    } else {
      pageUrl = `${PIXI_HUB_BASE}/albums/`;
      const response = await fetch(pageUrl, { headers, signal: options.signal });
      if (!response.ok) return null;
      html = await response.text();
      const pageNumberPattern = /<a\b[^>]*class\s*=\s*["'][^"']*\bpage-numbers\b[^"']*["'][^>]*>/gi;
      const pageNumbers = [...html.matchAll(pageNumberPattern)].map((match) => {
        const href = readHtmlAttribute(match[0], 'href');
        try {
          const pathname = new URL(decodeHtmlEntities(href), pageUrl).pathname;
          return Number(/\/page\/(\d+)\/?$/.exec(pathname)?.[1]) || 1;
        } catch {
          return 1;
        }
      });
      const page = randomInt(1, Math.max(1, ...pageNumbers));
      if (page > 1) {
        const pageUrlWithNumber = `${PIXI_HUB_BASE}/albums/page/${page}/`;
        const pageResponse = await fetch(pageUrlWithNumber, { headers, signal: options.signal });
        if (pageResponse.ok) {
          html = await pageResponse.text();
          pageUrl = pageUrlWithNumber;
        }
      }
    }

    const slugs = extractCardSlugs(html, pageUrl);
    const post = await pickPost(slugs, options.signal);
    if (!post) return null;
    const selected = post.images[randomInt(0, post.images.length - 1)] ?? post.images[0];
    if (!selected) return null;
    return {
      id: post.seriesId,
      title: post.title,
      url: selected.url,
      pageUrl: post.pageUrl,
      tags: post.tags,
      ...(selected.width ? { width: selected.width } : {}),
      ...(selected.height ? { height: selected.height } : {}),
      ...(post.publishedAt ? { publishedAt: post.publishedAt } : {}),
      images: post.images,
    };
  },
  async listLatest(limit, options = {}) {
    const first = await fetchAlbumPage(1, options.signal);
    if (!first) return [];
    const maxPage = Math.max(1, first.maxPage);
    const items: ProviderPic[] = [];
    const seenSlugs = new Set<string>();

    for (let page = 1; page <= maxPage && items.length < limit; page += 1) {
      const result = page === 1 ? first : await fetchAlbumPage(page, options.signal);
      if (!result) continue;
      for (const entry of result.entries) {
        if (items.length >= limit) break;
        if (seenSlugs.has(entry.slug)) continue;
        seenSlugs.add(entry.slug);
        const post = await loadPost(entry.slug, options.signal);
        if (!post || !post.images.length) continue;
        const selected = post.images[0];
        if (!selected) continue;
        const publishedAt =
          post.publishedAt ?? dateStringToDate(entry.date ?? todayDateString());
        items.push({
          id: post.seriesId,
          title: post.title,
          url: selected.url,
          pageUrl: post.pageUrl,
          tags: post.tags,
          ...(selected.width ? { width: selected.width } : {}),
          ...(selected.height ? { height: selected.height } : {}),
          publishedAt,
          images: post.images,
        });
      }
    }
    return items.slice(0, limit);
  },
  async listByDate(date, options = {}) {
    const first = await fetchAlbumPage(1, options.signal);
    if (!first) return [];
    const maxPage = Math.max(1, first.maxPage);

    const rangeForPage = async (page: number) => {
      if (page < 1 || page > maxPage) return null;
      const result = page === 1 ? first : await fetchAlbumPage(page, options.signal);
      if (!result) return null;
      const dates = result.entries
        .map((entry) => entry.date)
        .filter((value): value is string => Boolean(value))
        .sort();
      if (!dates.length) return null;
      return {
        entries: result.entries,
        min: dates[0] as string,
        max: dates[dates.length - 1] as string,
      };
    };

    let low = 1;
    let high = maxPage;
    let foundPage: number | null = null;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const info = await rangeForPage(mid);
      if (!info) break;
      if (date > info.max) high = mid - 1;
      else if (date < info.min) low = mid + 1;
      else {
        foundPage = mid;
        break;
      }
    }
    if (foundPage === null) return [];

    const matching = new Map<string, string>();
    for (const page of [foundPage - 1, foundPage, foundPage + 1]) {
      const info = await rangeForPage(page);
      if (!info) continue;
      for (const entry of info.entries) {
        if (entry.date === date && !matching.has(entry.slug)) {
          matching.set(entry.slug, date);
        }
      }
    }

    const items: ProviderPic[] = [];
    for (const [slug, cardDate] of matching) {
      const post = await loadPost(slug, options.signal);
      if (!post || !post.images.length) continue;
      const selected = post.images[0];
      if (!selected) continue;
      items.push({
        id: post.seriesId,
        title: post.title,
        url: selected.url,
        pageUrl: post.pageUrl,
        tags: post.tags,
        ...(selected.width ? { width: selected.width } : {}),
        ...(selected.height ? { height: selected.height } : {}),
        publishedAt: post.publishedAt ?? dateStringToDate(cardDate),
        images: post.images,
      });
    }
    return items;
  },
};
