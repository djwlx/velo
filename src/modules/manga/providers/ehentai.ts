import type {
  ProviderChapter,
  ProviderConnectionResult,
  ProviderImageResult,
  ProviderPage,
  ProviderRequestOptions,
  ProviderSearchOptions,
  ProviderSearchResult,
  ProviderSeries,
  ProviderSeriesSummary,
} from '../types.js';
import { decodeHtmlEntities, firstMatch, normalizeWhitespace, stripTags } from '../utils/html.js';
import { asArray, asNumber, asRecord, asString, uniqueStrings } from '../utils/parse.js';
import { DEFAULT_MANGA_USER_AGENT, MangaProviderError, providerFetch } from './http.js';

const DEFAULT_BASE_URL = 'https://e-hentai.org';
const SEARCH_PAGE_SIZE = 25;
const GALLERY_PAGE_LIMIT = 100;

export type EhentaiClientOptions = {
  baseUrl?: string;
  cookie?: string;
};

export type EhentaiId = { gid: string; token: string };

export function parseEhentaiId(value: string): EhentaiId | undefined {
  const trimmed = value.trim();
  const urlMatch = /\/g\/(\d+)\/([0-9a-fA-F]+)/.exec(trimmed);
  if (urlMatch) return { gid: urlMatch[1], token: urlMatch[2].toLowerCase() };
  const compact = /^(\d+)[_/:]([0-9a-fA-F]+)$/.exec(trimmed);
  if (compact) return { gid: compact[1], token: compact[2].toLowerCase() };
  return undefined;
}

function parseSearchRow(row: string, baseUrl: string): ProviderSeriesSummary | undefined {
  const galleryMatch = /\/g\/(\d+)\/([0-9a-fA-F]+)\//.exec(row);
  if (!galleryMatch) return undefined;
  const gid = galleryMatch[1];
  const token = galleryMatch[2].toLowerCase();
  const title =
    stripTags(firstMatch(row, /<div[^>]*class="[^"]*glink[^"]*"[^>]*>([\s\S]*?)<\/div>/i) ?? '') ||
    decodeHtmlEntities(firstMatch(row, /<img[^>]*alt="([^"]*)"/i) ?? '');
  const imgTag = firstMatch(row, /(<img[^>]*>)/i) ?? '';
  const coverUrl =
    decodeHtmlEntities(firstMatch(imgTag, /data-src="([^"]+)"/i) ?? '') ||
    decodeHtmlEntities(firstMatch(imgTag, /src="([^"]+)"/i) ?? '');
  const category = stripTags(
    firstMatch(row, /<div[^>]*class="[^"]*\bcn\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i) ?? '',
  );
  const tagTitles: string[] = [];
  for (const tagMatch of row.matchAll(/<div\b[^>]*class="[^"]*\b(?:gt|gtl)\b[^"]*"[^>]*>/gi)) {
    const tagTitle = firstMatch(tagMatch[0], /title="([^"]+)"/i);
    if (tagTitle) tagTitles.push(decodeHtmlEntities(tagTitle).trim());
  }
  const pagesText = stripTags(row).match(/(\d+)\s+pages?/i);
  if (!title || !coverUrl) return undefined;
  return {
    provider: 'ehentai',
    id: `${gid}_${token}`,
    title: normalizeWhitespace(title),
    coverUrl,
    tags: uniqueStrings([category, ...tagTitles]),
    pageCount: pagesText ? Number(pagesText[1]) : undefined,
    pageUrl: `${baseUrl}/g/${gid}/${token}/`,
  };
}

export function parseEhentaiSearchHtml(
  html: string,
  baseUrl: string,
): { items: ProviderSeriesSummary[]; hasNext: boolean } {
  const items: ProviderSeriesSummary[] = [];
  const tableMatch = /<table[^>]*class="[^"]*\bitg\b[^"]*"[^>]*>([\s\S]*?)<\/table>/i.exec(html);
  const tableHtml = tableMatch?.[1] ?? html;
  for (const rowMatch of tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const item = parseSearchRow(rowMatch[1], baseUrl);
    if (item) items.push(item);
  }
  return { items, hasNext: /id=["']dnext["']/i.test(html) };
}

function parseGdataEntry(entry: unknown): ProviderSeries | undefined {
  const record = asRecord(entry);
  if (!record) return undefined;
  const gid = asString(record.gid);
  const token = asString(record.token);
  const title = decodeHtmlEntities(asString(record.title)?.trim() ?? '');
  if (!gid || !token || !title) return undefined;
  const titleJpn = decodeHtmlEntities(asString(record.title_jpn)?.trim() ?? '');
  const tags = uniqueStrings(
    asArray(record.tags).map((tag) => {
      const recordTag = asRecord(tag);
      if (recordTag) {
        const namespace = asString(recordTag.namespace)?.trim();
        const name = asString(recordTag.name)?.trim();
        return namespace && name ? `${namespace}:${name}` : name;
      }
      return asString(tag)?.trim();
    }),
  );
  const authors = uniqueStrings(
    tags.filter((tag) => tag.startsWith('artist:')).map((tag) => tag.slice('artist:'.length)),
  );
  const category = asString(record.category)?.trim();
  const coverUrl = asString(record.thumb);
  const posted = asNumber(record.posted);
  return {
    provider: 'ehentai',
    id: `${gid}_${token.toLowerCase()}`,
    title: normalizeWhitespace(title),
    ...(titleJpn && titleJpn !== title ? { aliases: [titleJpn] } : {}),
    ...(authors.length > 0 ? { author: authors[0], authors, artists: authors } : {}),
    ...(coverUrl ? { coverUrl } : {}),
    tags: uniqueStrings([category, ...tags]),
    pageCount: asNumber(record.filecount),
    ...(posted && posted > 0 ? { publishedAt: new Date(posted * 1000).toISOString() } : {}),
    pageUrl: `${DEFAULT_BASE_URL}/g/${gid}/${token}/`,
  };
}

function parseGalleryLinks(html: string): { links: string[]; maxPage: number } {
  const links = new Set<string>();
  for (const match of html.matchAll(/https?:\/\/[^"'\s<>]+\/s\/[a-z0-9]+\/\d+-\d+/gi)) {
    links.add(decodeHtmlEntities(match[0]));
  }
  let maxPage = 0;
  for (const match of html.matchAll(/[?&]p=(\d+)/g)) {
    const page = Number(match[1]);
    if (Number.isFinite(page) && page > maxPage) maxPage = page;
  }
  return { links: [...links], maxPage };
}

function pageIndexFromUrl(url: string): number {
  const match = /-(\d+)$/.exec(url);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

export class EhentaiClient {
  readonly baseUrl: string;
  private readonly cookie: string;

  constructor(options: EhentaiClientOptions = {}) {
    this.baseUrl = (options.baseUrl?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.cookie = options.cookie?.trim() ?? '';
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    const cookie = [this.cookie, 'nw=1'].filter(Boolean).join('; ');
    return {
      'User-Agent': DEFAULT_MANGA_USER_AGENT,
      Cookie: cookie,
      ...extra,
    };
  }

  private async fetchText(
    pathOrUrl: string,
    options: ProviderRequestOptions = {},
    extraHeaders: Record<string, string> = {},
  ) {
    const url = pathOrUrl.startsWith('http')
      ? pathOrUrl
      : `${this.baseUrl}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
    const response = await providerFetch(url, {
      headers: this.headers(extraHeaders),
      signal: options.signal,
      timeoutMs: options.timeoutMs,
    });
    const text = await response.text();
    if (!text.trim()) throw new MangaProviderError('E-Hentai 返回空响应');
    return text;
  }

  async search(options: ProviderSearchOptions): Promise<ProviderSearchResult> {
    const page = Math.max(1, options.page ?? 1);
    const keyword = options.keyword.trim();
    const query = keyword
      ? `?f_search=${encodeURIComponent(keyword)}&page=${page - 1}`
      : `?page=${page - 1}`;
    const html = await this.fetchText(`/${query}`, options);
    const { items, hasNext } = parseEhentaiSearchHtml(html, this.baseUrl);
    return {
      provider: 'ehentai',
      providerName: 'E-Hentai',
      page,
      hasNext,
      items,
      ...(items.length === SEARCH_PAGE_SIZE || hasNext
        ? {}
        : { total: (page - 1) * SEARCH_PAGE_SIZE + items.length }),
    };
  }

  async getSeries(id: string, options: ProviderRequestOptions = {}): Promise<ProviderSeries> {
    const parsed = parseEhentaiId(id);
    if (!parsed) throw new MangaProviderError('E-Hentai 画廊 ID 无效', 400);
    const apiUrl = this.baseUrl.includes('exhentai')
      ? 'https://exhentai.org/api.php'
      : 'https://api.e-hentai.org/api.php';
    const response = await providerFetch(apiUrl, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        method: 'gdata',
        gidlist: [[Number(parsed.gid), parsed.token]],
        namespace: 1,
      }),
      signal: options.signal,
      timeoutMs: options.timeoutMs,
    });
    const json = asRecord(await response.json());
    const entry = asArray(json?.gmetadata)[0];
    const series = parseGdataEntry(entry);
    if (series) {
      return { ...series, pageUrl: `${this.baseUrl}/g/${parsed.gid}/${parsed.token}/` };
    }
    const error = asString(json?.error);
    throw new MangaProviderError(error ? `E-Hentai ${error}` : 'E-Hentai 画廊不存在', 404);
  }

  async getChapters(
    seriesId: string,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderChapter[]> {
    const series = await this.getSeries(seriesId, options);
    return [
      {
        provider: 'ehentai',
        id: seriesId,
        seriesId,
        title: series.title,
        index: 1,
        pageCount: series.pageCount,
      },
    ];
  }

  async getPages(chapterId: string, options: ProviderRequestOptions = {}): Promise<ProviderPage[]> {
    const parsed = parseEhentaiId(chapterId);
    if (!parsed) throw new MangaProviderError('E-Hentai 画廊 ID 无效', 400);
    const galleryUrl = `${this.baseUrl}/g/${parsed.gid}/${parsed.token}/`;
    const firstHtml = await this.fetchText(`${galleryUrl}?nw=session`, options);
    const first = parseGalleryLinks(firstHtml);
    const links = new Set(first.links);
    const maxPage = Math.min(first.maxPage, GALLERY_PAGE_LIMIT);
    for (let page = 1; page <= maxPage; page += 1) {
      const html = await this.fetchText(`${galleryUrl}?p=${page}`, options);
      for (const link of parseGalleryLinks(html).links) links.add(link);
    }
    return [...links]
      .sort((a, b) => pageIndexFromUrl(a) - pageIndexFromUrl(b))
      .map((url, index) => ({ provider: 'ehentai', index: index + 1, url }));
  }

  async resolvePageImage(
    page: ProviderPage,
    options: ProviderRequestOptions = {},
  ): Promise<string> {
    const html = await this.fetchText(page.url, options, { Referer: `${this.baseUrl}/` });
    const imgTag =
      firstMatch(html, /(<img[^>]*\bid=["']img["'][^>]*>)/i) ??
      firstMatch(html, /(<img[^>]*src=["'][^"']+["'][^>]*\bid=["']img["'][^>]*>)/i);
    if (!imgTag) throw new MangaProviderError('E-Hentai 页面图片地址解析失败');
    const src = firstMatch(imgTag, /\bsrc=["']([^"']+)["']/i);
    if (!src) throw new MangaProviderError('E-Hentai 页面图片地址解析失败');
    return decodeHtmlEntities(src);
  }

  async fetchImageUrl(
    url: string,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderImageResult> {
    if (/\/s\/[a-z0-9]+\/\d+-\d+/i.test(url)) {
      return this.fetchPageImage({ provider: 'ehentai', index: 1, url }, options);
    }
    const response = await providerFetch(url, {
      headers: this.headers({
        Referer: `${this.baseUrl}/`,
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      }),
      signal: options.signal,
      timeoutMs: options.timeoutMs,
    });
    return {
      data: new Uint8Array(await response.arrayBuffer()),
      contentType: response.headers.get('content-type') || 'image/jpeg',
    };
  }

  async fetchPageImage(
    page: ProviderPage,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderImageResult> {
    const imageUrl = page.url.includes('/s/')
      ? await this.resolvePageImage(page, options)
      : page.url;
    return this.fetchImageUrl(imageUrl, options);
  }

  async checkAvailable(options: ProviderRequestOptions = {}): Promise<ProviderConnectionResult> {
    if (this.baseUrl.includes('exhentai') && !this.cookie) {
      return { available: false, message: 'ExHentai 需要配置 Cookie' };
    }
    const text = await this.fetchText('/', options);
    const reachable = /<title>|E-Hentai|ExHentai/i.test(text);
    return reachable
      ? { available: true, message: this.baseUrl }
      : { available: false, message: '页面内容不是 E-Hentai 漫画站' };
  }
}
