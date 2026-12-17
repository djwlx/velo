import type { PicProvider } from '../types.js';
import { cosplayteleProvider } from './cosplaytele.js';
import { danbooruProvider } from './danbooru.js';
import { gelbooruProvider } from './gelbooru.js';
import { nudecosplayProvider } from './nudecosplay.js';
import { pixibbProvider } from './pixibb.js';
import { pornpicsProvider } from './pornpics.js';
import { xiurenProvider } from './xiuren.js';
import { yandereProvider } from './yandere.js';

export {
  cosplayteleProvider,
  danbooruProvider,
  gelbooruProvider,
  nudecosplayProvider,
  pixibbProvider,
  pornpicsProvider,
  xiurenProvider,
  yandereProvider,
};

export const picProviders: readonly PicProvider[] = [
  pixibbProvider,
  xiurenProvider,
  pornpicsProvider,
  cosplayteleProvider,
  nudecosplayProvider,
  danbooruProvider,
  yandereProvider,
  gelbooruProvider,
];

const PROVIDER_ALIASES: Record<string, string> = {
  'yande.re': 'yandere',
  yande: 'yandere',
  '秀人网': 'xiuren',
  '秀人': 'xiuren',
};

export function findPicProvider(value: string): PicProvider | undefined {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return undefined;
  const key = PROVIDER_ALIASES[normalized] ?? normalized;
  return picProviders.find(
    (provider) => provider.key === key || provider.name.toLowerCase() === normalized,
  );
}
