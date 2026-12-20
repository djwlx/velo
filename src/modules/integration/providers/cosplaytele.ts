import type { PicProvider } from '../types.js';
import { createWordPressProvider } from './wordpress.js';

export const cosplayteleProvider: PicProvider = createWordPressProvider({
  key: 'cosplaytele',
  name: 'CosplayTele',
  category: 1,
  apiUrl: 'https://cosplaytele.com/wp-json/wp/v2',
  baseUrl: 'https://cosplaytele.com',
  referer: 'https://cosplaytele.com/',
  categories: [193, 194],
  aiCategories: [589],
});
