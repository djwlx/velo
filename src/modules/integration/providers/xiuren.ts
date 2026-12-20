import type { PicProvider } from '../types.js';
import { createWordPressProvider } from './wordpress.js';

export const xiurenProvider: PicProvider = createWordPressProvider({
  key: 'xiuren',
  name: '秀人网',
  category: 1,
  apiUrl: 'https://xiuren.biz/wp-json/wp/v2',
  baseUrl: 'https://xiuren.biz',
  referer: 'https://xiuren.biz/',
  aiCategories: [1558],
  aiTags: [1559, 1560],
});
