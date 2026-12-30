import { getConfigValues } from '@/services/config';
import type { ConfigValueKey } from '@/services/config';

export const PICACG_CONFIG_KEYS: ConfigValueKey[] = [
  'picacgEmail',
  'picacgPassword',
];

export const EHENTAI_CONFIG_KEYS: ConfigValueKey[] = [
  'ehentaiBaseUrl',
  'ehentaiUsername',
  'ehentaiCookie',
];

export const JMCOMIC_CONFIG_KEYS: ConfigValueKey[] = [
  'jmcomicBaseUrl',
  'jmcomicUsername',
  'jmcomicPassword',
];

export const loadPicacgConfig = () => getConfigValues(PICACG_CONFIG_KEYS);

export const loadEhentaiConfig = () => getConfigValues(EHENTAI_CONFIG_KEYS);

export const loadJmcomicConfig = () => getConfigValues(JMCOMIC_CONFIG_KEYS);
