import { findPicProvider } from './providers/index.js';
import type { PicCategory } from './types.js';

export type RandomPicQuery = {
  category?: PicCategory;
  keyword?: string;
  provider?: string;
};

export type RandomPicQueryError = 'invalidCategory' | 'invalidProvider' | 'invalidRequest';

export type ParsedRandomPicQuery =
  | { ok: true; value: RandomPicQuery }
  | { ok: false; message: RandomPicQueryError };

export function parseRandomPicQuery(input: {
  category?: string;
  keyword?: string;
  provider?: string;
}): ParsedRandomPicQuery {
  const rawCategory = input.category?.trim();
  let category: PicCategory | undefined;
  if (rawCategory) {
    if (rawCategory === '1') category = 1;
    else if (rawCategory === '2') category = 2;
    else return { ok: false, message: 'invalidCategory' };
  }

  const keyword = input.keyword?.trim() || undefined;
  if (keyword && keyword.length > 200) return { ok: false, message: 'invalidRequest' };

  const rawProvider = input.provider?.trim() || undefined;
  let providerKey: string | undefined;
  if (rawProvider) {
    const provider = findPicProvider(rawProvider);
    if (!provider) return { ok: false, message: 'invalidProvider' };
    if (category && provider.category !== category) {
      return { ok: false, message: 'invalidProvider' };
    }
    providerKey = provider.key;
  }

  return {
    ok: true,
    value: {
      ...(category ? { category } : {}),
      ...(keyword ? { keyword } : {}),
      ...(providerKey ? { provider: providerKey } : {}),
    },
  };
}
