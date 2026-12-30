import { getConfigValue, setConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { validateMangaConfigValue } from '../../config/utils/manga.js';
import { EhentaiClient } from '../providers/ehentai.js';
import type { JmcomicProfile } from '../providers/jmcomic.js';
import { JmcomicClient } from '../providers/jmcomic.js';
import { PicacgClient } from '../providers/picacg.js';
import type {
  MangaProviderKey,
  MangaProviderSummary,
  ProviderChapter,
  ProviderConnectionResult,
  ProviderDownloadInfo,
  ProviderImageResult,
  ProviderPage,
  ProviderRequestOptions,
  ProviderSearchOptions,
  ProviderSearchResult,
  ProviderSeries,
  ProviderSeriesSummary,
} from '../types.js';
import { buildMangaProxyImageUrl } from '../utils/proxy.js';

const PROVIDER_NAMES: Record<MangaProviderKey, string> = {
  picacg: 'PicACG',
  ehentai: 'E-Hentai',
  jmcomic: '禁漫天堂',
};

const PROVIDER_ORDER: readonly MangaProviderKey[] = ['picacg', 'ehentai', 'jmcomic'];

export class MangaProviderNotConfiguredError extends Error {
  constructor(message = '漫画提供商未配置') {
    super(message);
    this.name = 'MangaProviderNotConfiguredError';
  }
}

export function isMangaProviderKey(value: string): value is MangaProviderKey {
  return value === 'picacg' || value === 'ehentai' || value === 'jmcomic';
}

export type MangaDownloadQualityOption = {
  value: string;
  label: string;
  description?: string;
};

const PROVIDER_QUALITY_OPTIONS: Record<MangaProviderKey, readonly MangaDownloadQualityOption[]> = {
  picacg: [
    { value: 'original', label: '原图' },
    { value: 'high', label: '高清' },
    { value: 'medium', label: '标清' },
    { value: 'low', label: '低清' },
  ],
  ehentai: [
    {
      value: 'original',
      label: '原图',
      description: '从 fullimg 获取原图，需要登录 Cookie，可能消耗配额/GP；失败时自动回退重采样图',
    },
    {
      value: '2560',
      label: '2560x',
      description: '需要账号有 H@H 权限；不可用时自动回退',
    },
    {
      value: '1920',
      label: '1920x',
      description: '需要账号有 H@H 权限；不可用时自动回退',
    },
    { value: '1280', label: '1280x', description: '页面默认重采样尺寸；不可用时自动回退' },
    { value: '800', label: '800x', description: '较低分辨率重采样，省流量' },
  ],
  jmcomic: [{ value: 'original', label: '原图', description: '禁漫仅提供原图' }],
};

export function getMangaProviderName(key: MangaProviderKey): string {
  return PROVIDER_NAMES[key];
}

export function getMangaDownloadQualities(
  key: MangaProviderKey,
): readonly MangaDownloadQualityOption[] {
  return PROVIDER_QUALITY_OPTIONS[key];
}

export function isSupportedMangaQuality(key: MangaProviderKey, quality: string): boolean {
  return PROVIDER_QUALITY_OPTIONS[key].some((option) => option.value === quality);
}

function configValue(key: ConfigKey): string {
  const raw = getConfigValue(key) ?? '';
  return validateMangaConfigValue(key, raw) ? '' : raw.trim();
}

const LOCAL_PROXY_CONFIG_KEYS: Record<MangaProviderKey, ConfigKey> = {
  picacg: ConfigKey.picacgLocalProxy,
  ehentai: ConfigKey.ehentaiLocalProxy,
  jmcomic: ConfigKey.jmcomicLocalProxy,
};

export function isMangaLocalProxyEnabled(key: MangaProviderKey): boolean {
  const value = getConfigValue(LOCAL_PROXY_CONFIG_KEYS[key]);
  return value === undefined || value.trim() === '' || value === 'true';
}

function proxyAssetUrl(key: MangaProviderKey, url: string | undefined): string | undefined {
  if (!url || !isMangaLocalProxyEnabled(key)) return url;
  if (url.startsWith('/api/manga/image')) return url;
  return buildMangaProxyImageUrl(key, url);
}

function proxySeriesSummary(summary: ProviderSeriesSummary): ProviderSeriesSummary {
  const coverUrl = proxyAssetUrl(summary.provider, summary.coverUrl);
  if (!coverUrl || coverUrl === summary.coverUrl) return summary;
  return { ...summary, coverUrl };
}

function createPicacgClient(imageQuality?: string): PicacgClient | undefined {
  const email = configValue(ConfigKey.picacgEmail);
  const password = getConfigValue(ConfigKey.picacgPassword) ?? '';
  if (!email || !password || validateMangaConfigValue(ConfigKey.picacgPassword, password)) {
    return undefined;
  }
  return new PicacgClient({
    email,
    password,
    ...(imageQuality ? { imageQuality } : {}),
  });
}

function createEhentaiClient(): EhentaiClient {
  const baseUrl = configValue(ConfigKey.ehentaiBaseUrl);
  return new EhentaiClient({
    ...(baseUrl ? { baseUrl } : {}),
    cookie: getConfigValue(ConfigKey.ehentaiCookie) ?? '',
  });
}

function persistJmSessionCookie(sessionCookie: string): void {
  if (!validateMangaConfigValue(ConfigKey.jmcomicCookie, sessionCookie)) {
    setConfigValue(ConfigKey.jmcomicCookie, sessionCookie);
  }
}

function persistJmProfile(profile: JmcomicProfile): void {
  if (profile.uid && !validateMangaConfigValue(ConfigKey.jmcomicUid, profile.uid)) {
    setConfigValue(ConfigKey.jmcomicUid, profile.uid);
  }
  if (
    profile.username &&
    !validateMangaConfigValue(ConfigKey.jmcomicDisplayName, profile.username)
  ) {
    setConfigValue(ConfigKey.jmcomicDisplayName, profile.username);
  }
  if (profile.avatarUrl && !validateMangaConfigValue(ConfigKey.jmcomicAvatar, profile.avatarUrl)) {
    setConfigValue(ConfigKey.jmcomicAvatar, profile.avatarUrl);
  }
}

function createJmcomicClient(): JmcomicClient {
  const baseUrl = configValue(ConfigKey.jmcomicBaseUrl);
  const username = configValue(ConfigKey.jmcomicUsername);
  const password = getConfigValue(ConfigKey.jmcomicPassword) ?? '';
  const hasValidCredentials =
    Boolean(username) &&
    Boolean(password) &&
    !validateMangaConfigValue(ConfigKey.jmcomicPassword, password);
  const cookie = getConfigValue(ConfigKey.jmcomicCookie)?.trim() ?? '';
  return new JmcomicClient({
    ...(baseUrl ? { baseUrl } : {}),
    ...(hasValidCredentials ? { username, password } : {}),
    ...(cookie && !validateMangaConfigValue(ConfigKey.jmcomicCookie, cookie) ? { cookie } : {}),
    onSessionCookie: persistJmSessionCookie,
    onProfile: persistJmProfile,
  });
}

export type MangaProviderTestInput = {
  email?: string;
  username?: string;
  password?: string;
  baseUrl?: string;
  cookie?: string;
};

function persistPicacgProfile(username: string | undefined, avatarUrl: string | undefined): void {
  const trimmed = username?.trim();
  if (trimmed && trimmed.length <= 256 && !/[\r\n]/.test(trimmed)) {
    if (getConfigValue(ConfigKey.picacgUsername) !== trimmed) {
      setConfigValue(ConfigKey.picacgUsername, trimmed);
    }
  }
  const avatar = avatarUrl?.trim();
  if (
    avatar &&
    !validateMangaConfigValue(ConfigKey.picacgAvatar, avatar) &&
    getConfigValue(ConfigKey.picacgAvatar) !== avatar
  ) {
    setConfigValue(ConfigKey.picacgAvatar, avatar);
  }
}

function displayHost(value: string): string {
  try {
    return new URL(value).hostname;
  } catch {
    return value;
  }
}

export function listMangaProviderSummaries(): MangaProviderSummary[] {
  const picacgClient = createPicacgClient();
  const picacgEmail = configValue(ConfigKey.picacgEmail);
  const picacgUsername = getConfigValue(ConfigKey.picacgUsername)?.trim() ?? '';
  const picacgAvatar = getConfigValue(ConfigKey.picacgAvatar)?.trim() ?? '';
  const ehentaiBaseUrl = configValue(ConfigKey.ehentaiBaseUrl) || 'https://e-hentai.org';
  const ehentaiCookie = getConfigValue(ConfigKey.ehentaiCookie)?.trim() ?? '';
  const ehentaiUsername = configValue(ConfigKey.ehentaiUsername);
  const jmcomicBaseUrl = configValue(ConfigKey.jmcomicBaseUrl);
  const jmcomicUsername = configValue(ConfigKey.jmcomicUsername);
  const jmcomicDisplayName = configValue(ConfigKey.jmcomicDisplayName) || jmcomicUsername;
  const jmcomicAvatar = configValue(ConfigKey.jmcomicAvatar);
  const jmcomicPassword = getConfigValue(ConfigKey.jmcomicPassword) ?? '';
  const jmcomicLoggedIn =
    Boolean(jmcomicUsername) &&
    Boolean(jmcomicPassword) &&
    !validateMangaConfigValue(ConfigKey.jmcomicPassword, jmcomicPassword);
  return PROVIDER_ORDER.map((key) => {
    if (key === 'picacg') {
      return {
        key,
        name: PROVIDER_NAMES[key],
        configured: picacgClient !== undefined,
        requiresAuth: true,
        identifier: picacgClient ? picacgEmail || 'PicACG' : 'PicACG',
        ...(picacgUsername ? { username: picacgUsername } : {}),
        ...(picacgAvatar ? { avatarUrl: proxyAssetUrl(key, picacgAvatar) } : {}),
        detail: picacgClient ? (picacgUsername ? '已登录' : '已配置，等待验证') : '未配置',
      };
    }
    if (key === 'ehentai') {
      return {
        key,
        name: PROVIDER_NAMES[key],
        configured: true,
        requiresAuth: false,
        identifier: displayHost(ehentaiBaseUrl),
        ...(ehentaiUsername ? { username: ehentaiUsername } : {}),
        detail: ehentaiCookie ? '已配置 Cookie' : '未配置 Cookie',
      };
    }
    return {
      key,
      name: PROVIDER_NAMES[key],
      configured: true,
      requiresAuth: false,
      identifier: jmcomicBaseUrl ? displayHost(jmcomicBaseUrl) : '禁漫天堂',
      ...(jmcomicDisplayName ? { username: jmcomicDisplayName } : {}),
      ...(jmcomicAvatar ? { avatarUrl: proxyAssetUrl(key, jmcomicAvatar) } : {}),
      detail: jmcomicLoggedIn ? '已配置登录' : '游客模式',
    };
  });
}

export function isProviderReady(key: MangaProviderKey): boolean {
  if (key === 'picacg') return createPicacgClient() !== undefined;
  return true;
}

function requirePicacgClient(imageQuality?: string): PicacgClient {
  const client = createPicacgClient(imageQuality);
  if (!client) throw new MangaProviderNotConfiguredError('请先配置 PicACG 账号');
  return client;
}

export async function searchMangaProvider(
  key: MangaProviderKey,
  options: ProviderSearchOptions,
): Promise<ProviderSearchResult> {
  const result = await (() => {
    switch (key) {
      case 'picacg':
        return requirePicacgClient().search(options);
      case 'ehentai':
        return createEhentaiClient().search(options);
      case 'jmcomic':
        return createJmcomicClient().search(options);
    }
  })();
  return { ...result, items: result.items.map(proxySeriesSummary) };
}

export async function getMangaProviderSeriesRaw(
  key: MangaProviderKey,
  id: string,
  options: ProviderRequestOptions = {},
): Promise<ProviderSeries> {
  switch (key) {
    case 'picacg':
      return requirePicacgClient().getSeries(id, options);
    case 'ehentai':
      return createEhentaiClient().getSeries(id, options);
    case 'jmcomic':
      return createJmcomicClient().getSeries(id, options);
  }
}

export async function getMangaProviderSeries(
  key: MangaProviderKey,
  id: string,
  options: ProviderRequestOptions = {},
): Promise<ProviderSeries> {
  return proxySeriesSummary(await getMangaProviderSeriesRaw(key, id, options));
}

export async function getMangaProviderChapters(
  key: MangaProviderKey,
  seriesId: string,
  options: ProviderRequestOptions = {},
): Promise<ProviderChapter[]> {
  switch (key) {
    case 'picacg':
      return requirePicacgClient().getChapters(seriesId, options);
    case 'ehentai':
      return createEhentaiClient().getChapters(seriesId, options);
    case 'jmcomic':
      return createJmcomicClient().getChapters(seriesId, options);
  }
}

export async function getMangaProviderPagesRaw(
  key: MangaProviderKey,
  chapterId: string,
  options: ProviderRequestOptions = {},
): Promise<ProviderPage[]> {
  switch (key) {
    case 'picacg':
      return requirePicacgClient(options.quality).getPages(chapterId, options);
    case 'ehentai':
      return createEhentaiClient().getPages(chapterId, options);
    case 'jmcomic':
      return createJmcomicClient().getPages(chapterId, options);
  }
}

export async function getMangaProviderPages(
  key: MangaProviderKey,
  chapterId: string,
  options: ProviderRequestOptions = {},
): Promise<ProviderPage[]> {
  const pages = await getMangaProviderPagesRaw(key, chapterId, options);
  if (!isMangaLocalProxyEnabled(key)) return pages;
  return pages.map((page) => ({
    provider: page.provider,
    index: page.index,
    url: buildMangaProxyImageUrl(key, page.url),
  }));
}

export async function fetchMangaProviderPageImage(
  key: MangaProviderKey,
  page: ProviderPage,
  options: ProviderRequestOptions = {},
): Promise<ProviderImageResult> {
  switch (key) {
    case 'picacg':
      return requirePicacgClient(options.quality).fetchPageImage(page, options);
    case 'ehentai':
      return createEhentaiClient().fetchPageImage(page, options);
    case 'jmcomic':
      return createJmcomicClient().fetchPageImage(page, options);
  }
}

export async function getMangaProviderDownloadInfo(
  key: MangaProviderKey,
  seriesId: string,
  quality: string,
  options: ProviderRequestOptions = {},
): Promise<ProviderDownloadInfo> {
  if (key === 'ehentai') {
    return createEhentaiClient().getDownloadInfo(seriesId, quality, {
      ...options,
      quality,
    });
  }
  return { provider: key, quality, gpRequired: false, loginRequired: false, loggedIn: true };
}

export async function fetchMangaProviderProxyImage(
  key: MangaProviderKey,
  url: string,
  options: ProviderRequestOptions = {},
): Promise<ProviderImageResult> {
  switch (key) {
    case 'picacg':
      return requirePicacgClient().fetchImageUrl(url, options);
    case 'ehentai':
      return createEhentaiClient().fetchImageUrl(url, options);
    case 'jmcomic':
      return createJmcomicClient().fetchImageUrl(url, options);
  }
}

function createTestClient(
  key: MangaProviderKey,
  input: MangaProviderTestInput,
): PicacgClient | EhentaiClient | JmcomicClient {
  if (key === 'picacg') {
    const email = input.email?.trim() ?? configValue(ConfigKey.picacgEmail);
    const password = input.password ?? getConfigValue(ConfigKey.picacgPassword) ?? '';
    if (
      !email ||
      !password ||
      validateMangaConfigValue(ConfigKey.picacgEmail, email) ||
      validateMangaConfigValue(ConfigKey.picacgPassword, password)
    ) {
      throw new MangaProviderNotConfiguredError('请先填写 PicACG 账号和密码');
    }
    return new PicacgClient({ email, password });
  }
  if (key === 'ehentai') {
    const candidateBaseUrl = input.baseUrl?.trim() ?? configValue(ConfigKey.ehentaiBaseUrl);
    if (candidateBaseUrl && validateMangaConfigValue(ConfigKey.ehentaiBaseUrl, candidateBaseUrl)) {
      throw new MangaProviderNotConfiguredError('E-Hentai 站点地址格式无效');
    }
    const cookie = input.cookie?.trim() ?? getConfigValue(ConfigKey.ehentaiCookie) ?? '';
    if (cookie && validateMangaConfigValue(ConfigKey.ehentaiCookie, cookie)) {
      throw new MangaProviderNotConfiguredError('E-Hentai Cookie 格式无效');
    }
    return new EhentaiClient({
      ...(candidateBaseUrl ? { baseUrl: candidateBaseUrl } : {}),
      cookie,
    });
  }
  const candidateBaseUrl = input.baseUrl?.trim() ?? configValue(ConfigKey.jmcomicBaseUrl);
  if (candidateBaseUrl && validateMangaConfigValue(ConfigKey.jmcomicBaseUrl, candidateBaseUrl)) {
    throw new MangaProviderNotConfiguredError('禁漫天堂站点地址格式无效');
  }
  const username = input.username?.trim() ?? configValue(ConfigKey.jmcomicUsername);
  const password = input.password ?? getConfigValue(ConfigKey.jmcomicPassword) ?? '';
  if (username || password) {
    if (
      !username ||
      !password ||
      validateMangaConfigValue(ConfigKey.jmcomicUsername, username) ||
      validateMangaConfigValue(ConfigKey.jmcomicPassword, password)
    ) {
      throw new MangaProviderNotConfiguredError('请同时填写有效的禁漫天堂账号和密码');
    }
  }
  return new JmcomicClient({
    ...(candidateBaseUrl ? { baseUrl: candidateBaseUrl } : {}),
    ...(username && password ? { username, password } : {}),
    onSessionCookie: persistJmSessionCookie,
    onProfile: persistJmProfile,
  });
}

export async function testMangaProviderConnection(
  key: MangaProviderKey,
  options: ProviderRequestOptions = {},
  input: MangaProviderTestInput = {},
): Promise<ProviderConnectionResult> {
  const client = createTestClient(key, input);
  const result = await client.checkAvailable(options);
  if (key === 'picacg') persistPicacgProfile(result.message, result.avatarUrl);
  const avatarUrl = proxyAssetUrl(key, result.avatarUrl);
  return avatarUrl && avatarUrl !== result.avatarUrl ? { ...result, avatarUrl } : result;
}
