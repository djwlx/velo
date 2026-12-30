import { createDecipheriv, createHash } from 'node:crypto';

import sharp from 'sharp';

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
import { decodeHtmlEntities, stripTags } from '../utils/html.js';
import {
  asArray,
  asNumber,
  asRecord,
  asString,
  asStringArray,
  uniqueStrings,
} from '../utils/parse.js';
import { MangaProviderError, providerFetch } from './http.js';

const DEFAULT_IMAGE_BASE_URL = 'https://cdn-msp.jmapinodeudzn.net';
const JM_APP_VERSION = '2.0.16';
const JM_APP_PACKAGE = 'com.example.app';
const JM_AUTH_SECRET = '18comicAPPContent';
const JM_PAYLOAD_SECRET = '185Hcomic3PAPP7R';
const DOMAIN_SECRET = 'diosfjckwpqpdfjkvnqQjsik';
const DOMAIN_LIST_URL = 'https://rup4a04-c02.tos-cn-hongkong.bytepluses.com/newsvr-2025.txt';
const FALLBACK_DOMAINS = [
  'www.cdnbtd.net',
  'www.cdnutc.cc',
  'www.cdngwc.net',
  'www.cdngwc.club',
  'www.cdnbtd.me',
];
const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36';
const CACHE_TTL_MS = 30 * 60 * 1000;
const SEARCH_PAGE_SIZE = 80;
const SCRAMBLE_THRESHOLD_1 = 220980;
const SCRAMBLE_THRESHOLD_2 = 268850;
const SCRAMBLE_THRESHOLD_3 = 421926;

export type JmcomicProfile = {
  uid?: string;
  username?: string;
  avatarUrl?: string;
};

export type JmcomicClientOptions = {
  baseUrl?: string;
  imageBaseUrl?: string;
  username?: string;
  password?: string;
  cookie?: string;
  onSessionCookie?: (cookie: string) => void;
  onProfile?: (profile: JmcomicProfile) => void;
  now?: () => number;
};

let domainCache: { domains: string[]; expiresAt: number } | undefined;
const imageBaseCache = new Map<string, { url: string; expiresAt: number }>();
const sessionCache = new Map<string, { cookie: string; expiresAt: number }>();
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function md5Hex(value: string): string {
  return createHash('md5').update(value).digest('hex');
}

function decryptAesEcbBase64(data: string, secret: string): string {
  const key = Buffer.from(md5Hex(secret), 'utf8');
  const decipher = createDecipheriv('aes-256-ecb', key, null);
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(data, 'base64')),
    decipher.final(),
  ]).toString('utf8');
  const start = decrypted.search(/[{[]/);
  const end = Math.max(decrypted.lastIndexOf('}'), decrypted.lastIndexOf(']'));
  if (start < 0 || end < start) throw new MangaProviderError('禁漫天堂响应格式无效');
  return decrypted.slice(start, end + 1);
}

function parseJmJson<T>(encrypted: string, time: number): T {
  return JSON.parse(decryptAesEcbBase64(encrypted, `${time}${JM_PAYLOAD_SECRET}`)) as T;
}

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function parseComicSummary(
  comic: unknown,
  imageBaseUrl: string,
): ProviderSeriesSummary | undefined {
  const record = asRecord(comic);
  if (!record) return undefined;
  const id = asString(record.id)?.trim();
  const title = (asString(record.name) ?? asString(record.title))?.trim();
  if (!id || !/^\d+$/.test(id) || !title) return undefined;
  const category = asRecord(record.category);
  const subCategory = asRecord(record.category_sub);
  const author = asString(record.author)?.trim();
  return {
    provider: 'jmcomic',
    id,
    title,
    ...(author ? { author } : {}),
    coverUrl: `${imageBaseUrl}/media/albums/${id}_3x4.jpg`,
    tags: uniqueStrings([
      asString(category?.title),
      asString(subCategory?.title),
      ...asStringArray(record.tags),
    ]),
    description: asString(record.description)?.trim() || undefined,
    pageUrl: `https://18comic.vip/album/${id}/`,
  };
}

function parseAlbumJson(data: unknown): {
  series: ProviderSeries;
  chapters: ProviderChapter[];
} {
  const record = asRecord(data);
  if (!record) throw new MangaProviderError('禁漫天堂作品数据无效');
  const id = asString(record.id)?.trim();
  const title = decodeHtmlEntities(asString(record.name)?.trim() ?? '');
  if (!id || !title) throw new MangaProviderError('禁漫天堂作品不存在', 404);
  const authors = asStringArray(record.author);
  const works = asStringArray(record.works);
  const actors = asStringArray(record.actors);
  const tags = asStringArray(record.tags);
  const addtime = asNumber(record.addtime);
  const coverUrl = `${DEFAULT_IMAGE_BASE_URL}/media/albums/${id}_3x4.jpg`;
  const series: ProviderSeries = {
    provider: 'jmcomic',
    id,
    title,
    ...(authors.length > 0 ? { author: authors[0], authors, artists: authors } : {}),
    coverUrl,
    tags: uniqueStrings([...tags, ...works, ...actors]),
    description: stripTags(asString(record.description) ?? '') || undefined,
    ...(addtime && addtime > 0 ? { publishedAt: new Date(addtime * 1000).toISOString() } : {}),
    pageUrl: `https://18comic.vip/album/${id}/`,
  };

  const rawSeries = asArray(record.series)
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .map((item) => {
      const photoId = asString(item.id)?.trim();
      const sort = asNumber(item.sort) ?? 0;
      const name = stripTags(asString(item.name) ?? '');
      return { photoId, sort, name };
    })
    .filter((item): item is { photoId: string; sort: number; name: string } =>
      Boolean(item.photoId),
    )
    .sort((a, b) => a.sort - b.sort);
  const seen = new Set<string>();
  const chapters: ProviderChapter[] = [];
  for (const item of rawSeries) {
    if (seen.has(item.photoId)) continue;
    seen.add(item.photoId);
    const index = chapters.length + 1;
    chapters.push({
      provider: 'jmcomic',
      id: item.photoId,
      seriesId: id,
      title: item.name || `第${index}話`,
      index,
    });
  }
  if (chapters.length === 0) {
    chapters.push({ provider: 'jmcomic', id, seriesId: id, title: '第1話', index: 1 });
  }
  return { series, chapters };
}

export function computeJmScrambleSegments(photoId: string, fileName: string): number {
  const aid = Number(photoId);
  if (!Number.isFinite(aid) || aid < SCRAMBLE_THRESHOLD_1) return 0;
  if (aid < SCRAMBLE_THRESHOLD_2) return 10;
  const x = aid < SCRAMBLE_THRESHOLD_3 ? 10 : 8;
  const baseName = fileName
    .replace(/[?#].*$/, '')
    .replace(/^.*\//, '')
    .replace(/\.[^.]+$/, '');
  const hash = md5Hex(`${aid}${baseName}`);
  const remainder = hash.charCodeAt(hash.length - 1) % x;
  return remainder * 2 + 2;
}

export async function descrambleJmImage(
  bytes: Uint8Array,
  segments: number,
): Promise<ProviderImageResult | undefined> {
  if (segments <= 1) return undefined;
  const input = Buffer.from(bytes);
  const meta = await sharp(input).metadata();
  if (!meta.width || !meta.height || meta.format === 'gif') return undefined;
  const { data, info } = await sharp(input).raw().toBuffer({ resolveWithObject: true });
  const width = info.width;
  const height = info.height;
  const channels = info.channels;
  const rowsPerBlock = Math.floor(height / segments);
  const remainder = height % segments;
  if (rowsPerBlock <= 0) return undefined;
  const output = Buffer.alloc(data.length);
  const rowBytes = width * channels;
  let destRow = 0;
  for (let segment = 0; segment < segments; segment += 1) {
    const blockHeight = rowsPerBlock + (segment === 0 ? remainder : 0);
    const sourceStart = height - rowsPerBlock * (segment + 1) - remainder;
    const sourceOffset = sourceStart * rowBytes;
    const destOffset = destRow * rowBytes;
    output.set(data.subarray(sourceOffset, sourceOffset + blockHeight * rowBytes), destOffset);
    destRow += blockHeight;
  }
  const pipeline = sharp(output, { raw: { width, height, channels } });
  if (meta.format === 'png') {
    return { data: await pipeline.png().toBuffer(), contentType: 'image/png' };
  }
  if (meta.format === 'webp') {
    return { data: await pipeline.webp({ quality: 95 }).toBuffer(), contentType: 'image/webp' };
  }
  return { data: await pipeline.jpeg({ quality: 95 }).toBuffer(), contentType: 'image/jpeg' };
}

async function loadDomains(): Promise<string[]> {
  if (domainCache && domainCache.expiresAt > Date.now()) return domainCache.domains;
  let domains = FALLBACK_DOMAINS;
  try {
    const response = await providerFetch(DOMAIN_LIST_URL, { timeoutMs: 8_000 });
    const text = (await response.text()).trim();
    const parsed = JSON.parse(decryptAesEcbBase64(text, DOMAIN_SECRET)) as Record<string, unknown>;
    const servers = asStringArray(parsed.Server).map((domain) =>
      domain.replace(/^https?:\/\//i, '').replace(/\/+$/, ''),
    );
    if (servers.length > 0) domains = servers.slice(0, 4);
  } catch {
    // 域名列表刷新失败时继续使用内置线路。
  }
  domainCache = { domains, expiresAt: Date.now() + CACHE_TTL_MS };
  return domains;
}

function parseSetCookieHeaders(response: Response): string[] {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie();
  const raw = response.headers.get('set-cookie');
  return raw ? [raw] : [];
}

function mergeCookies(setCookies: readonly string[], avs: string | undefined): string {
  const cookies = new Map<string, string>();
  for (const header of setCookies) {
    const pair = header.split(';')[0]?.trim();
    if (!pair) continue;
    const separator = pair.indexOf('=');
    if (separator <= 0) continue;
    cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
  }
  if (avs) cookies.set('AVS', avs);
  return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
}

export class JmcomicClient {
  private readonly explicitBaseUrl: string;
  private readonly explicitImageBaseUrl: string;
  private readonly username: string;
  private readonly password: string;
  private readonly cookie: string;
  private readonly onSessionCookie?: (cookie: string) => void;
  private readonly onProfile?: (profile: JmcomicProfile) => void;
  private readonly now: () => number;
  private profile?: JmcomicProfile;

  constructor(options: JmcomicClientOptions = {}) {
    this.explicitBaseUrl = normalizeBaseUrl(options.baseUrl ?? '');
    this.explicitImageBaseUrl = normalizeBaseUrl(options.imageBaseUrl ?? '');
    this.username = options.username?.trim() ?? '';
    this.password = options.password ?? '';
    this.cookie = options.cookie?.trim() ?? '';
    this.onSessionCookie = options.onSessionCookie;
    this.onProfile = options.onProfile;
    this.now = options.now ?? (() => Date.now());
  }

  private get sessionKey(): string {
    return `${this.username}\n${this.password}`;
  }

  private async resolveBases(): Promise<string[]> {
    if (this.explicitBaseUrl) return [this.explicitBaseUrl];
    const domains = await loadDomains();
    return domains.map((domain) => `https://${domain}`);
  }

  private async requestEncrypted<T>(
    path: string,
    options: ProviderRequestOptions,
    method: 'GET' | 'POST',
    body: string | undefined,
    cookie: string | undefined,
  ): Promise<{ data: T; setCookies: string[] }> {
    const time = Math.floor(this.now() / 1000);
    const token = md5Hex(`${time}${JM_AUTH_SECRET}`);
    const headers: Record<string, string | undefined> = {
      Accept: '*/*',
      'Accept-Language': 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
      Origin: 'https://localhost',
      Referer: 'https://localhost/',
      'X-Requested-With': JM_APP_PACKAGE,
      Authorization: 'Bearer',
      token,
      tokenparam: `${time},${JM_APP_VERSION}`,
      'User-Agent': MOBILE_UA,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    };

    const bases = await this.resolveBases();
    let lastError: unknown;
    for (const base of bases) {
      try {
        const response = await providerFetch(`${base}${path}`, {
          method,
          headers,
          ...(body !== undefined ? { body } : {}),
          signal: options.signal,
          timeoutMs: options.timeoutMs,
          allowNonOk: true,
        });
        const text = await response.text();
        let json: Record<string, unknown> | undefined;
        try {
          json = asRecord(JSON.parse(text));
        } catch {
          json = undefined;
        }
        if (!response.ok) {
          const message =
            asString(json?.errorMsg) ?? asString(json?.msg) ?? `HTTP ${response.status}`;
          throw new MangaProviderError(`禁漫天堂 ${message}`, response.status);
        }
        if (!json) throw new MangaProviderError('禁漫天堂返回了无效响应');
        if (asNumber(json.code) !== undefined && asNumber(json.code) !== 200) {
          const message = asString(json.errorMsg) ?? asString(json.msg) ?? '请求失败';
          throw new MangaProviderError(`禁漫天堂 ${message}`);
        }
        const encrypted = asString(json.data);
        if (!encrypted) throw new MangaProviderError('禁漫天堂返回了无效数据');
        return {
          data: parseJmJson<T>(encrypted, time),
          setCookies: parseSetCookieHeaders(response),
        };
      } catch (error) {
        lastError = error;
        if (error instanceof MangaProviderError && error.status === 401) throw error;
      }
    }
    if (lastError instanceof MangaProviderError) throw lastError;
    throw new MangaProviderError(
      `禁漫天堂请求失败：${lastError instanceof Error ? lastError.message : '未知错误'}`,
    );
  }

  private async login(options: ProviderRequestOptions = {}): Promise<string> {
    const body = new URLSearchParams({
      username: this.username,
      password: this.password,
    }).toString();
    const { data, setCookies } = await this.requestEncrypted<Record<string, unknown>>(
      '/login',
      options,
      'POST',
      body,
      undefined,
    );
    const avs = asString(data.s)?.trim();
    if (!avs) throw new MangaProviderError('禁漫天堂登录失败：响应未返回有效会话');
    const cookie = mergeCookies(setCookies, avs);
    sessionCache.set(this.sessionKey, { cookie, expiresAt: Date.now() + SESSION_TTL_MS });
    this.onSessionCookie?.(cookie);

    const uid = asString(data.uid)?.trim();
    let profileData: Record<string, unknown> | undefined;
    if (uid) {
      try {
        const profileResponse = await this.requestEncrypted<Record<string, unknown>>(
          `/useredit/${encodeURIComponent(uid)}`,
          options,
          'GET',
          undefined,
          cookie,
        );
        profileData = profileResponse.data;
      } catch {
        // 登录响应已包含基础资料，资料接口失败时仍然保留可用会话。
      }
    }
    const displayName =
      asString(profileData?.nickName)?.trim() ||
      asString(profileData?.nickname)?.trim() ||
      asString(profileData?.fname)?.trim() ||
      asString(data.fname)?.trim() ||
      asString(data.username)?.trim() ||
      undefined;
    const photo =
      asString(profileData?.photo)?.trim() ||
      asString(profileData?.avatar)?.trim() ||
      asString(data.photo)?.trim() ||
      undefined;
    let avatarUrl: string | undefined;
    if (photo) {
      if (/^https?:\/\//i.test(photo)) {
        avatarUrl = photo;
      } else {
        const imageBase = await this.resolveImageBase(options).catch(() => DEFAULT_IMAGE_BASE_URL);
        avatarUrl = `${imageBase}/media/users/${photo.replace(/^\/+/, '')}`;
      }
    }
    const profile: JmcomicProfile = {
      ...(uid ? { uid } : {}),
      ...(displayName ? { username: displayName } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
    };
    this.profile = profile;
    this.onProfile?.(profile);
    return cookie;
  }

  private async resolveSessionCookie(
    options: ProviderRequestOptions,
    forceLogin = false,
  ): Promise<string | undefined> {
    if (!this.username || !this.password) return this.cookie || undefined;
    if (forceLogin) sessionCache.delete(this.sessionKey);
    const cached = sessionCache.get(this.sessionKey);
    if (cached && cached.expiresAt > Date.now()) return cached.cookie;
    if (!forceLogin && this.cookie) return this.cookie;
    return this.login(options);
  }

  private async apiRequest<T>(
    path: string,
    options: ProviderRequestOptions = {},
    method: 'GET' | 'POST' = 'GET',
    body?: string,
  ): Promise<T> {
    const cookie = await this.resolveSessionCookie(options);
    try {
      const result = await this.requestEncrypted<T>(path, options, method, body, cookie);
      return result.data;
    } catch (error) {
      if (
        error instanceof MangaProviderError &&
        error.status === 401 &&
        this.username &&
        this.password
      ) {
        const freshCookie = await this.resolveSessionCookie(options, true);
        const retry = await this.requestEncrypted<T>(path, options, method, body, freshCookie);
        return retry.data;
      }
      throw error;
    }
  }

  private async resolveImageBase(options: ProviderRequestOptions): Promise<string> {
    if (this.explicitImageBaseUrl) return this.explicitImageBaseUrl;
    const cached = imageBaseCache.get('default');
    if (cached && cached.expiresAt > Date.now()) return cached.url;
    try {
      const setting = await this.apiRequest<Record<string, unknown>>(
        '/setting?app_img_shunt=1&express=',
        options,
      );
      const host = asString(setting.img_host)?.trim();
      const url = host ? normalizeBaseUrl(host) : DEFAULT_IMAGE_BASE_URL;
      imageBaseCache.set('default', { url, expiresAt: Date.now() + CACHE_TTL_MS });
      return url;
    } catch {
      return DEFAULT_IMAGE_BASE_URL;
    }
  }

  async search(options: ProviderSearchOptions): Promise<ProviderSearchResult> {
    const page = Math.max(1, options.page ?? 1);
    const keyword = options.keyword.trim();
    const pagePart = page > 1 ? `&page=${page}` : '';
    const data = await this.apiRequest<Record<string, unknown>>(
      `/search?search_query=${encodeURIComponent(keyword)}&o=mr${pagePart}`,
      options,
    );
    const imageBaseUrl = await this.resolveImageBase(options);
    const content = asArray(data.content);
    const items = content
      .map((item) => parseComicSummary(item, imageBaseUrl))
      .filter((item): item is ProviderSeriesSummary => Boolean(item));
    const total = asNumber(data.total);
    return {
      provider: 'jmcomic',
      providerName: '禁漫天堂',
      page,
      total,
      hasNext: total !== undefined ? page * SEARCH_PAGE_SIZE < total : content.length > 0,
      items,
    };
  }

  async getSeries(id: string, options: ProviderRequestOptions = {}): Promise<ProviderSeries> {
    const numericId = id.trim().replace(/^jm/i, '');
    if (!/^\d+$/.test(numericId)) throw new MangaProviderError('禁漫天堂作品 ID 无效', 400);
    const data = await this.apiRequest<Record<string, unknown>>(`/album?id=${numericId}`, options);
    const { series } = parseAlbumJson({ ...data, id: asString(data.id) ?? numericId });
    const imageBaseUrl = await this.resolveImageBase(options);
    series.coverUrl = `${imageBaseUrl}/media/albums/${series.id}_3x4.jpg`;
    return series;
  }

  async getChapters(
    seriesId: string,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderChapter[]> {
    const numericId = seriesId.trim().replace(/^jm/i, '');
    if (!/^\d+$/.test(numericId)) throw new MangaProviderError('禁漫天堂作品 ID 无效', 400);
    const data = await this.apiRequest<Record<string, unknown>>(`/album?id=${numericId}`, options);
    const { chapters } = parseAlbumJson({ ...data, id: asString(data.id) ?? numericId });
    return chapters;
  }

  async getPages(chapterId: string, options: ProviderRequestOptions = {}): Promise<ProviderPage[]> {
    const photoId = chapterId.trim().replace(/^jm/i, '');
    if (!/^\d+$/.test(photoId)) throw new MangaProviderError('禁漫天堂章节 ID 无效', 400);
    const data = await this.apiRequest<Record<string, unknown>>(`/chapter?id=${photoId}`, options);
    const images = asStringArray(data.images);
    if (images.length === 0) return [];
    const imageBaseUrl = await this.resolveImageBase(options);
    const pages: ProviderPage[] = [];
    images.forEach((fileName, index) => {
      const cleanName = fileName.replace(/^\/+/, '');
      const segments = cleanName.toLowerCase().endsWith('.gif')
        ? 0
        : computeJmScrambleSegments(photoId, cleanName);
      pages.push({
        provider: 'jmcomic',
        index: index + 1,
        url: `${imageBaseUrl}/media/photos/${photoId}/${encodeURIComponent(cleanName)}`,
        ...(segments > 0
          ? { transform: { type: 'jm-scramble' as const, segments, aid: photoId } }
          : {}),
      });
    });
    return pages;
  }

  private async fetchRawImage(
    url: string,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderImageResult> {
    const cookie = sessionCache.get(this.sessionKey)?.cookie ?? this.cookie;
    const response = await providerFetch(url, {
      headers: {
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        Referer: 'https://localhost/',
        'X-Requested-With': JM_APP_PACKAGE,
        'User-Agent': MOBILE_UA,
        ...(cookie ? { Cookie: cookie } : {}),
      },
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
    const match = /\/media\/photos\/(\d+)\/([^/?#]+)/.exec(url);
    let segments = 0;
    if (match) {
      let fileName = match[2];
      try {
        fileName = decodeURIComponent(fileName);
      } catch {
        // 保留原始文件名继续尝试。
      }
      segments = fileName.toLowerCase().endsWith('.gif')
        ? 0
        : computeJmScrambleSegments(match[1], fileName);
    }
    const image = await this.fetchRawImage(url, options);
    if (segments > 1) {
      const decoded = await descrambleJmImage(image.data, segments);
      if (decoded) return decoded;
    }
    return image;
  }

  async fetchPageImage(
    page: ProviderPage,
    options: ProviderRequestOptions = {},
  ): Promise<ProviderImageResult> {
    const segments = page.transform?.type === 'jm-scramble' ? page.transform.segments : 0;
    const image = await this.fetchRawImage(page.url, options);
    if (segments > 1) {
      const decoded = await descrambleJmImage(image.data, segments);
      if (decoded) return decoded;
    }
    return image;
  }

  async checkAvailable(options: ProviderRequestOptions = {}): Promise<ProviderConnectionResult> {
    if (this.username && this.password) {
      await this.resolveSessionCookie(options, true);
      return {
        available: true,
        message: this.profile?.username ?? this.username,
        ...(this.profile?.avatarUrl ? { avatarUrl: this.profile.avatarUrl } : {}),
      };
    }
    const data = await this.apiRequest<Record<string, unknown>>(
      '/setting?app_img_shunt=1&express=',
      options,
    );
    const host = asString(data.img_host)?.trim();
    if (host) {
      const url = normalizeBaseUrl(host);
      imageBaseCache.set('default', { url, expiresAt: Date.now() + CACHE_TTL_MS });
    }
    return { available: true, message: host ? normalizeBaseUrl(host) : '连接成功' };
  }
}
