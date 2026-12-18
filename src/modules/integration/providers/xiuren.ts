import type {
  PicProvider,
  PicRequestOptions,
  PicSearchOptions,
  ProviderPic,
} from '../types.js';
import { createWordPressProvider } from './wordpress.js';

export const xiurenProvider: PicProvider = createWordPressProvider({
  key: 'xiuren',
  name: '秀人网',
  category: 1,
  apiUrl: 'https://xiuren.biz/wp-json/wp/v2',
  baseUrl: 'https://xiuren.biz',
  referer: 'https://xiuren.biz/',
  excludeCategories: [1558],
  excludeTags: [1559, 1560],
  titleNoise: /$^/,
});

/** 从秀人网随机获取一张图片。 */
export function randomPic(options: PicSearchOptions = {}): Promise<ProviderPic | null> {
  return xiurenProvider.random(options);
}

/** 检查秀人网是否可用。 */
export function isAvailable(options: PicRequestOptions = {}): Promise<boolean> {
  return xiurenProvider.isAvailable(options);
}
