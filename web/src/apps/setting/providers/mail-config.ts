import { getConfigValues } from '@/services/config';
import type { ConfigValueKey } from '@/services/config';

export const MAIL_CONFIG_KEYS: ConfigValueKey[] = [
  'mailHost',
  'mailPort',
  'mailSecure',
  'mailUser',
  'mailPassword',
  'mailFrom',
  'mailFromName',
];

export const loadMailConfig = () => getConfigValues(MAIL_CONFIG_KEYS);
