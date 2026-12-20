// 标签名称数据来自 EhTagTranslation/Database：
// https://github.com/EhTagTranslation/Database
// 许可：CC BY-NC-SA 3.0 CN，署名归 EhTagTranslation 全体编辑者。

import { femaleTags } from './female.js';
import { locationTags } from './location.js';
import { otherTags } from './other.js';

export { femaleTags, locationTags, otherTags };

export const tagLibrary = {
  female: femaleTags,
  location: locationTags,
  other: otherTags,
} as const;

export type TagNamespace = keyof typeof tagLibrary;

export const TAG_NAMESPACES = Object.keys(tagLibrary) as TagNamespace[];

export function listTagNames(): string[] {
  const names = new Set<string>();
  for (const tags of Object.values(tagLibrary)) {
    for (const name of Object.values(tags)) names.add(name);
  }
  return [...names];
}
