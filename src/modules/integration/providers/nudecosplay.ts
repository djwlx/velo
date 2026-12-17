import type {
  PicProvider,
  PicRequestOptions,
  PicSearchOptions,
  ProviderPic,
} from '../types.js';
import { createWordPressProvider } from './wordpress.js';

export const nudecosplayProvider: PicProvider = createWordPressProvider({
  key: 'nudecosplay',
  name: 'NudeCosplay',
  category: 1,
  apiUrl: 'https://nudecosplay.biz/wp-json/wp/v2',
  baseUrl: 'https://nudecosplay.biz',
  referer: 'https://nudecosplay.biz/',
  categories: [1790, 1794],
  excludeCategories: [3373],
  titleNoise: /\s*\/nudecosplay\.biz\/\s*$/i,
});

/** 从 NudeCosplay 随机获取一张图片。 */
export function randomPic(options: PicSearchOptions = {}): Promise<ProviderPic | null> {
  return nudecosplayProvider.random(options);
}

/** 检查 NudeCosplay 是否可用。 */
export function isAvailable(options: PicRequestOptions = {}): Promise<boolean> {
  return nudecosplayProvider.isAvailable(options);
}
