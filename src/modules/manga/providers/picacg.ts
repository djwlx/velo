import { createHmac, randomBytes } from 'node:crypto';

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
import {
  asArray,
  asNumber,
  asRecord,
  asString,
  asStringArray,
  uniqueStrings,
} from '../utils/parse.js';
import { MangaProviderError, providerFetch } from './http.js';

const DEFAULT_BASE_URL = 'https://picaapi.picacomic.com';
const API_KEY = 'C69BAF41DA5ABD1FFEDC6D2FEA56B';
const HMAC_KEY = '~d}$Q7$eIni=V)9\\RK/P.RM4;9[7|@/CA}b~OW!3?EV`:<>M7pddUBL5n|0/*Cn';
const APP_VERSION = '2.2.1.3.3.4';
const APP_BUILD_VERSION = '45';
const TOKEN_TTL_MS = 6 * 24 * 60 * 60 * 1000;
const PAGE_LOOP_LIMIT = 100;

export type PicacgClientOptions = {
  email: string;
  password: string;
  channel?: string;
  imageQuality?: string;
  baseUrl?: string;
};

type CachedToken = { token: string; expiresAt: number };
const tokenCache = new Map<string, CachedToken>();

export function createPicacgSignature(
  path: string,
  time: string,
  nonce: string,
  method: string,
): string {
  const raw = `${path}${time}${nonce}${method}${API_KEY}`.toLowerCase();
  return createHmac('sha256', HMAC_KEY).update(raw).digest('hex');
}

function buildMediaUrl(media: unknown): string | undefined {
  const record = asRecord(media);
  if (!record) return undefined;
  const path = asString(record.path);
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  const server = (asString(record.fileServer) || 'https://storage1.picacomic.com').replace(
    /\/+$/,
    '',
  );
  return `${server}/static/${path.replace(/^\/+/, '')}`;
}

function parseComicSummary(comic: unknown): ProviderSeriesSummary | undefined {
  const record = asRecord(comic);
  if (!record) return undefined;
  const id = asString(record['_id']) ?? asString(record.id);
  const title = asString(record.title)?.trim();
  if (!id || !title) return undefined;
  const author = asString(record.author)?.trim();
  return {
    provider: 'picacg',
    id,
    title,
    ...(author ? { author } : {}),
    coverUrl: buildMediaUrl(record.thumb),
    tags: uniqueStrings([...asStringArray(record.tags), ...asStringArray(record.categories)]),
    bookCount: asNumber(record.epsCount),
    pageCount: asNumber(record.pagesCount),
    description: asString(record.description)?.trim() || undefined,
  };
}

function parseEpsPages(data: Record<string, unknown>): {
  docs: unknown[];
  pages: number;
} {
  const eps = asRecord(data.eps);
  return { docs: asArray(eps?.docs), pages: asNumber(eps?.pages) ?? 1 };
}

export class PicacgClient {
  private readonly baseUrl: string;
  private readonly channel: string;
  private readonly imageQuality: string;
  private readonly email: string;
  private readonly password: string;

  constructor(options: PicacgClientOptions) {
    this.baseUrl = (options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.channel = options.channel?.trim() || '1';
    this.imageQuality = options.imageQuality?.trim() || 'original';
    this.email = options.email.trim();
    this.password = options.password;
  }

  private get cacheKey(): string {
    return `${this.baseUrl}\n${this.email}\n${this.password}`;
  }

  private buildHeaders(path: string, method: string, token?: string, channel = this.channel) {
    const time = String(Math.floor(Date.now() / 1000));
    const nonce = randomBytes(16).toString('hex');
    return {
      'api-key': API_KEY,
      accept: 'application/vnd.picacomic.com.v1+json',
      'app-channel': channel,
      ...(token ? { authorization: token } : {}),
      time,
      nonce,
      signature: createPicacgSignature(path, time, nonce, method.toUpperCase()),
      'app-version': APP_VERSION,
      'app-uuid': 'defaultUuid',
      'image-quality': this.imageQuality,
      'app-platform': 'android',
      'app-build-version': APP_BUILD_VERSION,
      'User-Agent': 'okhttp/3.8.1',
      'Content-Type': 'application/json; charset=UTF-8',
    };
  }

  private async send(
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>,
    token?: string,
    options: ProviderRequestOptions = {},
  ) {
    const response = await providerFetch(`${this.baseUrl}/${path}`, {
      method,
      headers: this.buildHeaders(
        path,
        method,
        token,
        path.startsWith('auth/') ? '1' : this.channel,
      ),
      body: body ? JSON.stringify(body) : undefined,
      signal: options.signal,
      timeoutMs: options.timeoutMs,
      allowNonOk: true,
    });
    const text = await response.text();
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new MangaProviderError('PicACG 返回了无效响应');
    }
    return { response, json };
  }

  private async signIn(options: ProviderRequestOptions = {}): Promise<string> {
    const cached = tokenCache.get(this.cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.token;

    const { response, json } = await this.send(
      'POST',
      'auth/sign-in',
      { email: this.email, password: this.password },
      undefined,
      options,
    );
    const token = asString(asRecord(json.data)?.token);
    if (!response.ok || !token) {
      const message =
        asString(json.message) ?? asString(json.error) ?? `登录失败（HTTP ${response.status}）`;
      throw new MangaProviderError(`PicACG ${message}`, response.status);
    }
    tokenCache.set(this.cacheKey, { token, expiresAt: Date.now() + TOKEN_TTL_MS });
    return token;
  }

  private async requestData(
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>,
    options: ProviderRequestOptions = {},
  ): Promise<Record<string, unknown>> {
    let token = await this.signIn(options);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { response, json } = await this.send(method, path, body, token, options);
      if (response.status === 401 && attempt === 0) {
        tokenCache.delete(this.cacheKey);
        token = await this.signIn(options);
        continue;
      }
      if (!response.ok) {
        const message = asString(json.message) ?? asString(json.error) ?? `HTTP ${response.status}`;
        throw new MangaProviderError(`PicACG ${message}`, response.status);
      }
      if (asNumber(json.code) !== undefined && asNumber(json.code) !== 200) {
        const message = asString(json.message) ?? asString(json.error) ?? '请求失败';
        throw new MangaProviderError(`PicACG ${message}`);
      }
      return asRecord(json.data) ?? {};
    }
    throw new MangaProviderError('PicACG 登录状态失效', 401);
  }

  async search(options: ProviderSearchOptions): Promise<ProviderSearchResult> {
    const page = Math.max(1, options.page ?? 1);
    const keyword = options.keyword.trim();
    let data: Record<string, unknown>;
    if (keyword) {
      data = await this.requestData(
        'POST',
        `comics/advanced-search?page=${page}`,
        {
          keyword,
          sort: 'dd',
        },
        options,
      );
    } else {
      data = await this.requestData('GET', `comics?page=${page}&s=dd`, undefined, options);
    }
    const comics = asRecord(data.comics);
    const docs = asArray(comics?.docs);
    const items = docs
      .map(parseComicSummary)
      .filter((item): item is ProviderSeriesSummary => Boolean(item));
    const totalPages = asNumber(comics?.pages) ?? page;
    return {
      provider: 'picacg',
      providerName: 'PicACG',
      page,
      total: asNumber(comics?.total),
      hasNext: page < totalPages,
      items,
    };
  }

  async getSeries(id: string, options: ProviderRequestOptions = {}): Promise<ProviderSeries> {
    const data = await this.requestData(
      'GET',
      `comics/${encodeURIComponent(id)}`,
      undefined,
      options,
    );
    const comic = asRecord(data.comic);
    if (!comic) throw new MangaProviderError('PicACG 作品不存在', 404);
    const record = asRecord(comic);
    const idValue = asString(record?.['_id']) ?? asString(record?.id);
    const title = asString(record?.title)?.trim();
    if (!idValue || !title) throw new MangaProviderError('PicACG 作品数据无效');
    const author = asString(record?.author)?.trim();
    const chineseTeam = asString(record?.chineseTeam)?.trim();
    return {
      provider: 'picacg',
      id: idValue,
      title,
      ...(author ? { author, authors: [author] } : {}),
      ...(chineseTeam ? { artists: [chineseTeam] } : {}),
      coverUrl: buildMediaUrl(record?.thumb),
      tags: uniqueStrings([
        ...asStringArray(record?.tags),
        ...asStringArray(record?.categories),
        chineseTeam,
      ]),
      bookCount: asNumber(record?.epsCount),
      pageCount: asNumber(record?.pagesCount),
      description: asString(record?.description)?.trim() || undefined,
      status:
        record?.finished === true
          ? 'completed'
          : record?.finished === false
            ? 'ongoing'
            : undefined,
      pageUrl: `https://manhuabika.com/comic/${idValue}`,
    };
  }

  async getChapters(
    seriesId: string,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderChapter[]> {
    const docs: Record<string, unknown>[] = [];
    let page = 1;
    let totalPages = 1;
    do {
      const data = await this.requestData(
        'GET',
        `comics/${encodeURIComponent(seriesId)}/eps?page=${page}`,
        undefined,
        options,
      );
      const parsed = parseEpsPages(data);
      docs.push(
        ...parsed.docs
          .map((item) => asRecord(item))
          .filter((item): item is Record<string, unknown> => Boolean(item)),
      );
      totalPages = parsed.pages;
      page += 1;
    } while (page <= totalPages && page <= PAGE_LOOP_LIMIT);

    const chapters: ProviderChapter[] = [];
    for (const doc of docs) {
      const order = asNumber(doc.order);
      if (order === undefined) continue;
      const title = asString(doc.title)?.trim() || `第${order}话`;
      chapters.push({
        provider: 'picacg',
        id: `${seriesId}_${order}`,
        seriesId,
        title,
        index: order,
        updatedAt: asString(doc.updated_at),
      });
    }
    return chapters.sort((a, b) => a.index - b.index);
  }

  async getPages(chapterId: string, options: ProviderRequestOptions = {}): Promise<ProviderPage[]> {
    const separator = chapterId.lastIndexOf('_');
    if (separator <= 0) throw new MangaProviderError('PicACG 章节 ID 无效', 400);
    const comicId = chapterId.slice(0, separator);
    const order = chapterId.slice(separator + 1);
    const pages: ProviderPage[] = [];
    let page = 1;
    let totalPages = 1;
    do {
      const data = await this.requestData(
        'GET',
        `comics/${encodeURIComponent(comicId)}/order/${encodeURIComponent(order)}/pages?page=${page}`,
        undefined,
        options,
      );
      const pageData = asRecord(data.pages);
      const docs = asArray(pageData?.docs);
      for (const doc of docs) {
        const media = asRecord(asRecord(doc)?.media);
        const url = buildMediaUrl(media);
        if (url) {
          pages.push({ provider: 'picacg', index: pages.length + 1, url });
        }
      }
      totalPages = asNumber(pageData?.pages) ?? 1;
      page += 1;
    } while (page <= totalPages && page <= PAGE_LOOP_LIMIT);
    return pages;
  }

  async fetchImageUrl(
    url: string,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderImageResult> {
    const response = await providerFetch(url, {
      headers: {
        'User-Agent': 'okhttp/3.8.1',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'image-quality': this.imageQuality,
      },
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
    return this.fetchImageUrl(page.url, options);
  }

  async checkAvailable(options: ProviderRequestOptions = {}): Promise<ProviderConnectionResult> {
    const data = await this.requestData('GET', 'users/profile', undefined, options);
    const user = asRecord(data.user);
    const name = asString(user?.name) ?? asString(user?.username);
    const avatarValue = user?.avatar;
    const avatarUrl =
      typeof avatarValue === 'string' && /^https?:\/\//i.test(avatarValue)
        ? avatarValue
        : buildMediaUrl(avatarValue);
    return {
      available: true,
      ...(name ? { message: name } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
    };
  }
}
