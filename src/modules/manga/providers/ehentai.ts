import type {
  ProviderChapter,
  ProviderConnectionResult,
  ProviderDownloadInfo,
  ProviderImageLimit,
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
    bookCount: 1,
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
    bookCount: 1,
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

function parseGpCost(text: string): { gp: number | null; label: string } {
  const cleaned = stripTags(text);
  if (!cleaned) return { gp: null, label: '' };
  if (/free/i.test(cleaned)) return { gp: 0, label: '免费' };
  const gpMatch = /([\d,]+)\s*GP/i.exec(cleaned);
  if (gpMatch) {
    const value = Number(gpMatch[1].replaceAll(',', ''));
    return Number.isFinite(value)
      ? { gp: value, label: `${gpMatch[1]} GP` }
      : { gp: null, label: cleaned };
  }
  return { gp: null, label: cleaned };
}

function extractArchiveCost(html: string, dltype: 'org' | 'res'): string | undefined {
  const formMatch = new RegExp(`name=["']?dltype["']?\\s+value=["']?${dltype}["']?`, 'i').exec(
    html,
  );
  if (!formMatch) return undefined;
  const segment = html.slice(Math.max(0, formMatch.index - 1200), formMatch.index);
  const matches = [
    ...segment.matchAll(/Download Cost:\s*(?:&nbsp;)?\s*<strong>([\s\S]*?)<\/strong>/gi),
  ];
  return matches.at(-1)?.[1]?.trim();
}

function parseImageLimitHtml(html: string): ProviderImageLimit | undefined {
  const limitMatch =
    /You are currently at <strong>([\d,]+)<\/strong>\s+towards your account limit of <strong>([\d,]+)<\/strong>/i.exec(
      html,
    ) ??
    /You are currently at <strong>([\d,]+)<\/strong>\s+towards a limit of <strong>([\d,]+)<\/strong>/i.exec(
      html,
    );
  if (!limitMatch) return undefined;
  const used = Number(limitMatch[1].replaceAll(',', ''));
  const total = Number(limitMatch[2].replaceAll(',', ''));
  if (!Number.isFinite(used) || !Number.isFinite(total)) return undefined;
  const resetMatch =
    /Reset Cost:\s*<strong>([\d,]+)<\/strong>\s*GP/i.exec(html) ??
    /spending\s*<strong>([\d,]+)<\/strong>\s*GP/i.exec(html);
  const resetCost = resetMatch ? Number(resetMatch[1].replaceAll(',', '')) : undefined;
  return {
    used,
    total,
    remaining: Math.max(0, total - used),
    ...(resetCost !== undefined && Number.isFinite(resetCost) ? { resetCostGp: resetCost } : {}),
    restricted: /restricted to lower-resolution images/i.test(html),
  };
}

export class EhentaiClient {
  readonly baseUrl: string;
  private readonly cookie: string;

  constructor(options: EhentaiClientOptions = {}) {
    this.baseUrl = (options.baseUrl?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.cookie = options.cookie?.trim() ?? '';
  }

  private headers(extra: Record<string, string> = {}, quality?: string): Record<string, string> {
    const cookies = [this.cookie, 'nw=1'];
    if (quality && /^\d+$/.test(quality)) cookies.push(`xres=${quality}`);
    const cookie = cookies.filter(Boolean).join('; ');
    return {
      'User-Agent': DEFAULT_MANGA_USER_AGENT,
      Cookie: cookie,
      ...extra,
    };
  }

  private applyResolution(url: string, quality?: string): string {
    if (!quality || !/^\d+$/.test(quality)) return url;
    return url.replace(/xres=(?:\d+|org)(?=[/;&]|$)/i, `xres=${quality}`);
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
      headers: this.headers(extraHeaders, options.quality),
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

  private parsePageImageUrls(html: string): {
    resizedUrl?: string;
    originalUrl?: string;
  } {
    const imgTag =
      firstMatch(html, /(<img[^>]*\bid=["']img["'][^>]*>)/i) ??
      firstMatch(html, /(<img[^>]*src=["'][^"']+["'][^>]*\bid=["']img["'][^>]*>)/i);
    const resizedRaw = imgTag ? firstMatch(imgTag, /\bsrc=["']([^"']+)["']/i) : undefined;
    const resizedUrl = resizedRaw ? decodeHtmlEntities(resizedRaw) : undefined;

    const fullImgRaw =
      firstMatch(html, /<a[^>]*href=["']([^"']*\/fullimg(?:\/|\.php\?)[^"']*)["']/i) ??
      firstMatch(html, /(https?:\/\/[^"'\s<>]*\/fullimg(?:\/|\.php\?)[^"'\s<>]*)/i);
    let originalUrl: string | undefined;
    if (fullImgRaw) {
      try {
        originalUrl = new URL(decodeHtmlEntities(fullImgRaw), this.baseUrl).toString();
      } catch {
        originalUrl = undefined;
      }
    }
    return {
      ...(resizedUrl ? { resizedUrl } : {}),
      ...(originalUrl ? { originalUrl } : {}),
    };
  }

  private async fetchRawImage(
    url: string,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderImageResult> {
    const response = await providerFetch(url, {
      headers: this.headers(
        {
          Referer: `${this.baseUrl}/`,
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        options.quality,
      ),
      signal: options.signal,
      timeoutMs: options.timeoutMs,
    });
    return {
      data: new Uint8Array(await response.arrayBuffer()),
      contentType: response.headers.get('content-type') || 'image/jpeg',
    };
  }

  async fetchImageUrl(
    url: string,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderImageResult> {
    if (/\/s\/[a-z0-9]+\/\d+-\d+/i.test(url)) {
      return this.fetchPageImage({ provider: 'ehentai', index: 1, url }, options);
    }
    return this.fetchRawImage(url, options);
  }

  async fetchPageImage(
    page: ProviderPage,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderImageResult> {
    if (!page.url.includes('/s/')) return this.fetchRawImage(page.url, options);
    const html = await this.fetchText(page.url, options, { Referer: `${this.baseUrl}/` });
    const { resizedUrl, originalUrl } = this.parsePageImageUrls(html);
    const requestedResizedUrl = resizedUrl
      ? this.applyResolution(resizedUrl, options.quality)
      : undefined;
    const candidates: string[] = [];
    if (options.quality === 'original' && originalUrl) candidates.push(originalUrl);
    if (requestedResizedUrl) candidates.push(requestedResizedUrl);
    if (resizedUrl && resizedUrl !== requestedResizedUrl) candidates.push(resizedUrl);
    if (!candidates.length) throw new MangaProviderError('E-Hentai 页面图片地址解析失败');

    let lastError: unknown;
    for (const candidate of candidates) {
      try {
        const image = await this.fetchRawImage(candidate, options);
        if (image.contentType.toLowerCase().startsWith('image/')) return image;
        lastError = new MangaProviderError('E-Hentai 返回的不是图片');
      } catch (error) {
        lastError = error;
      }
    }
    if (lastError instanceof Error) throw lastError;
    throw new MangaProviderError('E-Hentai 图片获取失败');
  }

  private async loadImageLimit(
    options: ProviderRequestOptions = {},
  ): Promise<ProviderImageLimit | undefined> {
    if (!this.cookie) return undefined;
    try {
      const html = await this.fetchText('/home.php', options, {
        Referer: `${this.baseUrl}/`,
      });
      return parseImageLimitHtml(html);
    } catch {
      return undefined;
    }
  }

  async getDownloadInfo(
    seriesId: string,
    quality: string,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderDownloadInfo> {
    const parsed = parseEhentaiId(seriesId);
    if (!parsed) throw new MangaProviderError('E-Hentai 画廊 ID 无效', 400);
    if (quality !== 'original') {
      const imageLimit = await this.loadImageLimit(options);
      return {
        provider: 'ehentai',
        quality,
        gpRequired: false,
        loginRequired: false,
        loggedIn: Boolean(this.cookie),
        costGp: null,
        costLabel: '不消耗 GP',
        sufficient: null,
        ...(imageLimit ? { imageLimit } : {}),
      };
    }
    const loginRequired = true;
    if (!this.cookie) {
      return {
        provider: 'ehentai',
        quality,
        gpRequired: true,
        loginRequired,
        loggedIn: false,
      };
    }
    const html = await this.fetchText(
      `/archiver.php?gid=${parsed.gid}&token=${parsed.token}`,
      options,
      { Referer: `${this.baseUrl}/g/${parsed.gid}/${parsed.token}/` },
    );
    const imageLimit = await this.loadImageLimit(options);
    const loginPage = /requires you to log on|act=Login&CODE=01/i.test(html);
    const gpMatch = /([\d,]+)\s*GP/i.exec(html);
    const creditsMatch = /([\d,]+)\s*Credits/i.exec(html);
    const gpBalance = gpMatch ? Number(gpMatch[1].replaceAll(',', '')) : undefined;
    const credits = creditsMatch ? Number(creditsMatch[1].replaceAll(',', '')) : undefined;
    const loggedIn = !loginPage && (gpBalance !== undefined || credits !== undefined);
    const costSource = extractArchiveCost(html, 'org');
    const parsedCost = costSource ? parseGpCost(costSource) : undefined;
    const sufficient =
      parsedCost?.gp !== null && parsedCost?.gp !== undefined && gpBalance !== undefined
        ? gpBalance >= parsedCost.gp
        : null;
    return {
      provider: 'ehentai',
      quality,
      gpRequired: true,
      loginRequired,
      loggedIn,
      ...(gpBalance !== undefined ? { gpBalance } : {}),
      ...(credits !== undefined ? { credits } : {}),
      ...(parsedCost ? { costGp: parsedCost.gp, costLabel: parsedCost.label } : {}),
      sufficient,
      ...(imageLimit ? { imageLimit } : {}),
    };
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
