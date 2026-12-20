import type { PicProvider } from '../types.js';
import { createWordPressProvider } from './wordpress.js';

export const nudecosplayProvider: PicProvider = createWordPressProvider({
  key: 'nudecosplay',
  name: 'NudeCosplay',
  category: 1,
  apiUrl: 'https://nudecosplay.biz/wp-json/wp/v2',
  baseUrl: 'https://nudecosplay.biz',
  referer: 'https://nudecosplay.biz/',
  categories: [1790, 1794],
  aiCategories: [3373],
  titleNoise: /\s*\/nudecosplay\.biz\/\s*$/i,
});
