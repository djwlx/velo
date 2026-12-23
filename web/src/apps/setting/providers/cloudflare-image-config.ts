import { getConfigValues } from '@/services/config';
import type { ConfigValueKey } from '@/services/config';

export const CLOUDFLARE_IMAGE_CONFIG_KEYS: ConfigValueKey[] = [
  'cloudflareImageBaseUrl',
  'cloudflareImageApiToken',
  'cloudflareImageUploadFolder',
  'cloudflareImageSmallChannelName',
  'cloudflareImageLargeChannelName',
  'cloudflareImageLargeChannelType',
  'cloudflareImageUploadThread',
];

export const loadCloudflareImageConfig = () =>
  getConfigValues(CLOUDFLARE_IMAGE_CONFIG_KEYS);
