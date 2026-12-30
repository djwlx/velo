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
import { ProviderHttpError, fetchJson, probeUrl } from './http.js';

const DANBOORU_API = 'https://danbooru.donmai.us';
const DANBOORU_UA = 'HentaiPark (Danbooru image integration)';
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif']);

type DanbooruPost = {
  id?: number | string;
  file_url?: string;
  large_file_url?: string;
  preview_file_url?: string;
  file_ext?: string;
  is_deleted?: boolean;
  is_banned?: boolean;
  rating?: string;
  tag_string_artist?: string;
  tag_string_copyright?: string;
  tag_string_character?: string;
  tag_string_general?: string;
  image_width?: number;
  image_height?: number;
  created_at?: string | number;
};

function parseCreatedAt(value: unknown): Date | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value < 1e12 ? value * 1000 : value);
  }
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function readablePost(post: DanbooruPost): boolean {
  if (!post || post.is_deleted || post.is_banned) return false;
  if (post.file_ext && !IMAGE_EXTENSIONS.has(post.file_ext.toLowerCase())) return false;
  const id = String(post.id ?? '');
  if (!/^[1-9]\d{0,11}$/.test(id)) return false;
  return Boolean(post.file_url || post.large_file_url || post.preview_file_url);
}

function toItem(post: DanbooruPost): ProviderPic | null {
  if (!readablePost(post)) return null;
  const id = String(post.id);
  const rawUrl = post.file_url || post.large_file_url || post.preview_file_url;
  const url = resolveHttpsUrl(rawUrl, `${DANBOORU_API}/`, ['donmai.us']);
  if (!url) return null;

  const titleParts = [
    ...splitTags(post.tag_string_character),
    ...splitTags(post.tag_string_copyright),
  ].map((tag) => tag.replace(/_/g, ' '));
  const tags = [
    ...splitTags(post.tag_string_artist),
    ...splitTags(post.tag_string_copyright),
    ...splitTags(post.tag_string_character),
    ...splitTags(post.tag_string_general),
  ];
  if (typeof post.rating === 'string' && post.rating) tags.unshift(`rating:${post.rating}`);

  const width = positiveNumber(post.image_width);
  const height = positiveNumber(post.image_height);
  const publishedAt = parseCreatedAt(post.created_at);
  return {
    id,
    title: stripHtml(titleParts.join('、')) || `Danbooru #${id}`,
    url,
    pageUrl: `${DANBOORU_API}/posts/${id}`,
    tags,
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    ...(publishedAt ? { publishedAt } : {}),
    images: [{ url, ...(width ? { width } : {}), ...(height ? { height } : {}) }],
  };
}

export const danbooruProvider: PicProvider = {
  key: 'danbooru',
  name: 'Danbooru',
  category: 2,
  // Danbooru 使用的 Cloudflare 会拦截普通浏览器 UA 与 Sec-Fetch 跨站请求头，
  // 下载图片需保持与 API 一致的自定义 UA。
  imageHeaders: {
    'User-Agent': DANBOORU_UA,
    'Sec-Fetch-Dest': null,
    'Sec-Fetch-Mode': null,
    'Sec-Fetch-Site': null,
  },
  isAvailable(options: PicRequestOptions = {}) {
    return probeUrl(`${DANBOORU_API}/posts.json`, {
      params: { limit: 1 },
      headers: {
        Accept: 'application/json',
        'User-Agent': DANBOORU_UA,
      },
      signal: options.signal,
    });
  },
  async random(options = {}) {
    const keyword = options.keyword?.trim();
    const phrase = underscoreSearchPhrase(keyword);
    const load = (tags: string | undefined) =>
      fetchJson<unknown>(`${DANBOORU_API}/posts.json`, {
        params: {
          limit: 20,
          tags,
        },
        headers: {
          Accept: 'application/json',
          'User-Agent': DANBOORU_UA,
        },
        signal: options.signal,
      });

    let data: unknown;
    let usedPhrase = false;
    let limitError: unknown;
    try {
      ({ data } = await load(keyword));
    } catch (error) {
      // 匿名搜索超过标签上限时，回退到把普通短语合并为单个下划线标签。
      if (!phrase || !(error instanceof ProviderHttpError) || error.status !== 422) throw error;
      limitError = error;
      usedPhrase = true;
      ({ data } = await load(phrase));
    }
    if (!usedPhrase && Array.isArray(data) && !data.length && phrase) {
      usedPhrase = true;
      ({ data } = await load(phrase));
    }
    if (limitError && Array.isArray(data) && !data.length) throw limitError;
    if (!Array.isArray(data)) return null;
    const items = shuffled(data as DanbooruPost[])
      .map(toItem)
      .filter((item): item is ProviderPic => Boolean(item));
    return pickRandom(items) ?? null;
  },
  async listByDate(date, options = {}) {
    const items: ProviderPic[] = [];
    const headers = {
      Accept: 'application/json',
      'User-Agent': DANBOORU_UA,
    };
    for (let page = 1; page <= 100; page += 1) {
      const { data } = await fetchJson<unknown>(`${DANBOORU_API}/posts.json`, {
        params: { limit: 200, page, tags: `date:${date}` },
        headers,
        signal: options.signal,
      });
      if (!Array.isArray(data) || !data.length) break;
      for (const post of data as DanbooruPost[]) {
        const item = toItem(post);
        if (item) items.push(item);
      }
      if (data.length < 200) break;
    }
    return items;
  },
  async listLatest(limit, options = {}) {
    const items: ProviderPic[] = [];
    const seen = new Set<string>();
    const headers = {
      Accept: 'application/json',
      'User-Agent': DANBOORU_UA,
    };
    const pageSize = Math.max(1, Math.min(100, limit));
    for (let page = 1; page <= 100 && items.length < limit; page += 1) {
      const { data } = await fetchJson<unknown>(`${DANBOORU_API}/posts.json`, {
        params: { limit: pageSize, page, tags: 'order:id_desc' },
        headers,
        signal: options.signal,
      });
      if (!Array.isArray(data) || !data.length) break;
      for (const post of data as DanbooruPost[]) {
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
