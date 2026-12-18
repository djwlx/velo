import type {
  PicProvider,
  PicRequestOptions,
  PicSearchOptions,
  ProviderPic,
} from '../types.js';
import { createWordPressProvider } from './wordpress.js';

export const cosplayteleProvider: PicProvider = createWordPressProvider({
  key: 'cosplaytele',
  name: 'CosplayTele',
  category: 1,
  apiUrl: 'https://cosplaytele.com/wp-json/wp/v2',
  baseUrl: 'https://cosplaytele.com',
  referer: 'https://cosplaytele.com/',
  categories: [193, 194],
  excludeCategories: [589],
  titleNoise: /$^/,
});

/** 从 CosplayTele 随机获取一张图片。 */
export function randomPic(options: PicSearchOptions = {}): Promise<ProviderPic | null> {
  return cosplayteleProvider.random(options);
}

/** 检查 CosplayTele 是否可用。 */
export function isAvailable(options: PicRequestOptions = {}): Promise<boolean> {
  return cosplayteleProvider.isAvailable(options);
}
