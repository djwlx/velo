import type {
  PicProvider,
  PicRequestOptions,
  PicSearchOptions,
  ProviderPic,
} from '../types.js';
import { createWordPressProvider } from './wordpress.js';

export const pixibbProvider: PicProvider = createWordPressProvider({
  key: 'pixibb',
  name: 'PixiBB',
  category: 1,
  apiUrl: 'https://sexy.pixibb.com/wp-json/wp/v2',
  baseUrl: 'https://sexy.pixibb.com',
  referer: 'https://hub.pixibb.com/',
  categories: [10, 112],
  excludeCategories: [74, 209, 24, 119],
  excludeTags: [3472, 3821, 3535, 3881],
});

/** 从 PixiBB 随机获取一张图片。 */
export function randomPic(options: PicSearchOptions = {}): Promise<ProviderPic | null> {
  return pixibbProvider.random(options);
}

/** 检查 PixiBB 是否可用。 */
export function isAvailable(options: PicRequestOptions = {}): Promise<boolean> {
  return pixibbProvider.isAvailable(options);
}
