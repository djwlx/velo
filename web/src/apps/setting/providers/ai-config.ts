import { getConfigValues } from '@/services/config';
import type { ConfigValueKey } from '@/services/config';

export const AI_CONFIG_KEYS: ConfigValueKey[] = [
  'aiBaseUrl',
  'aiApiKey',
  'aiModel',
];

export const loadAiConfig = () => getConfigValues(AI_CONFIG_KEYS);
