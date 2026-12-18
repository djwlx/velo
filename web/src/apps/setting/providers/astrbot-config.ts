import { getConfigValues } from '@/services/config';
import type { ConfigValueKey } from '@/services/config';

export const ASTRBOT_CONFIG_KEYS: ConfigValueKey[] = [
  'astrbotBaseUrl',
  'astrbotApiKey',
  'astrbotRecipient',
];

export const loadAstrBotConfig = () => getConfigValues(ASTRBOT_CONFIG_KEYS);
