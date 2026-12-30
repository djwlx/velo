import { pickRandom } from '../../../utils/number.js';
import type { PicProvider, PicRequestOptions, ProviderPic } from '../types.js';
import {
  positiveNumber,
  resolveHttpsUrl,
  shuffled,
  splitTags,
  stripHtml,
  underscoreSearchPhrase,
} from '../utils/providers.js';
import { fetchJson, probeUrl } from './http.js';

const YANDERE_BASE = 'https://yande.re';
const YANDERE_REFERER = 'https://yande.re/';
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp']);

type YanderePost = {
  id?: number | string;
  file_url?: string;
  jpeg_url?: string;
  sample_url?: string;
  preview_url?: string;
  file_ext?: string;
  tags?: string;
  rating?: string;
  score?: number;
  width?: number;
  height?: number;
  created_at?: number | string;
};

function parseCreatedAt(value: unknown): Date | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value < 1e12 ? value * 1000 : value);
  }
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function toItem(post: YanderePost): ProviderPic | null {
  const id = String(post?.id ?? '');
  if (!/^[1-9]\d{0,11}$/.test(id)) return null;
  const rawUrl = post.file_url || post.jpeg_url || post.sample_url || post.preview_url;
  if (!rawUrl) return null;
  if (post.file_ext && !IMAGE_EXTENSIONS.has(post.file_ext.toLowerCase())) return null;
  const url = resolveHttpsUrl(rawUrl, `${YANDERE_BASE}/`, ['yande.re']);
  if (!url) return null;

  const tags = splitTags(post.tags);
  const width = positiveNumber(post.width);
  const height = positiveNumber(post.height);
  const publishedAt = parseCreatedAt(post.created_at);
  return {
    id,
    title: stripHtml(tags.slice(0, 8).join(' ')) || `yande.re #${id}`,
    url,
    pageUrl: `${YANDERE_BASE}/post/show/${id}`,
    tags: [...(post.rating ? [`rating:${post.rating}`] : []), ...tags],
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    ...(publishedAt ? { publishedAt } : {}),
    images: [{ url, ...(width ? { width } : {}), ...(height ? { height } : {}) }],
  };
}

export const yandereProvider: PicProvider = {
  key: 'yandere',
  name: 'yande.re',
  category: 2,
  referer: YANDERE_REFERER,
  isAvailable(options: PicRequestOptions = {}) {
    return probeUrl(`${YANDERE_BASE}/post.json`, {
      params: { limit: 1 },
      headers: {
        Accept: 'application/json',
        Referer: YANDERE_REFERER,
      },
      signal: options.signal,
    });
  },
  async random(options = {}) {
    const keyword = options.keyword?.trim();
    const load = (tags: string | undefined) =>
      fetchJson<unknown>(`${YANDERE_BASE}/post.json`, {
        params: {
          limit: 20,
          tags,
        },
        headers: {
          Accept: 'application/json',
          Referer: YANDERE_REFERER,
        },
        signal: options.signal,
      });
    let { data } = await load(keyword);
    const phrase = underscoreSearchPhrase(keyword);
    if (Array.isArray(data) && !data.length && phrase) {
      ({ data } = await load(phrase));
    }
    if (!Array.isArray(data)) return null;
    const items = shuffled(data as YanderePost[])
      .map(toItem)
      .filter((item): item is ProviderPic => Boolean(item));
    return pickRandom(items) ?? null;
  },
  async listByDate(date, options = {}) {
    const items: ProviderPic[] = [];
    const headers = {
      Accept: 'application/json',
      Referer: YANDERE_REFERER,
    };
    for (let page = 1; page <= 100; page += 1) {
      const { data } = await fetchJson<unknown>(`${YANDERE_BASE}/post.json`, {
        params: { limit: 100, page, tags: `date:${date}` },
        headers,
        signal: options.signal,
      });
      if (!Array.isArray(data) || !data.length) break;
      for (const post of data as YanderePost[]) {
        const item = toItem(post);
        if (item) items.push(item);
      }
      if (data.length < 100) break;
    }
    return items;
  },
  async listLatest(limit, options = {}) {
    const items: ProviderPic[] = [];
    const seen = new Set<string>();
    const headers = {
      Accept: 'application/json',
      Referer: YANDERE_REFERER,
    };
    const pageSize = Math.max(1, Math.min(100, limit));
    for (let page = 1; page <= 100 && items.length < limit; page += 1) {
      const { data } = await fetchJson<unknown>(`${YANDERE_BASE}/post.json`, {
        params: { limit: pageSize, page, tags: 'order:id' },
        headers,
        signal: options.signal,
      });
      if (!Array.isArray(data) || !data.length) break;
      for (const post of data as YanderePost[]) {
        const item = toItem(post);
        if (!item || seen.has(item.id)) continue;
        seen.add(item.id);
        items.push(item);
        if (items.length >= limit) break;
      }
      if (data.length < pageSize) break;
    }
    return items.slice(0, limit);
  },
};
