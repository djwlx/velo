import { CloudflareImageClient } from '../../../libs/cloudflare-image/index.js';
import type { CloudflareImageUploadChannel } from '../../../libs/cloudflare-image/index.js';
import { getCloudflareImageConfig } from './config.js';

const HF_DIRECT_THRESHOLD = 20 * 1024 * 1024;
const CHANNEL_TYPES_TTL_MS = 5 * 60 * 1000;
const channelTypeCache = new Map<
  string,
  { expiresAt: number; types: Map<string, CloudflareImageUploadChannel> }
>();

async function resolveChannelTypes(
  client: CloudflareImageClient,
): Promise<Map<string, CloudflareImageUploadChannel>> {
  const cached = channelTypeCache.get(client.baseUrl);
  if (cached && cached.expiresAt > Date.now()) return cached.types;
  const types = new Map<string, CloudflareImageUploadChannel>();
  try {
    const response = await client.channels.list();
    for (const [channelType, channels] of Object.entries(response)) {
      if (!Array.isArray(channels)) continue;
      for (const channel of channels) {
        const name = channel && typeof channel.name === 'string' ? channel.name.trim() : '';
        if (name) types.set(name, channelType as CloudflareImageUploadChannel);
      }
    }
    channelTypeCache.set(client.baseUrl, {
      expiresAt: Date.now() + CHANNEL_TYPES_TTL_MS,
      types,
    });
  } catch {
    return types;
  }
  return types;
}

export function isCloudflareImageUploadConfigured(): boolean {
  return getCloudflareImageConfig() !== null;
}

export async function uploadCloudflareImage(input: {
  bytes: Uint8Array;
  contentType: string;
  filename: string;
  signal?: AbortSignal;
}): Promise<string | null> {
  const config = getCloudflareImageConfig();
  if (!config) return null;
  const client = new CloudflareImageClient(config);
  const channelTypes = await resolveChannelTypes(client);
  const uploadConfig = config.upload ?? {};
  const size = input.bytes.byteLength;
  let smallChannelNames: string[] | undefined;
  let uploadChannel: CloudflareImageUploadChannel | undefined;
  if (size < HF_DIRECT_THRESHOLD) {
    const names = uploadConfig.smallChannelNames ?? [];
    if (names.length) {
      const picked = names[Math.floor(Math.random() * names.length)];
      if (picked) {
        smallChannelNames = [picked];
        uploadChannel = channelTypes.get(picked);
      }
    }
  } else if (!uploadConfig.largeChannelType && uploadConfig.largeChannelName) {
    uploadChannel = channelTypes.get(uploadConfig.largeChannelName);
  }
  const result = await client.uploader.put(input.bytes, {
    filename: input.filename,
    contentType: input.contentType,
    ...(input.signal ? { signal: input.signal } : {}),
    ...(smallChannelNames ? { smallChannelNames } : {}),
    ...(uploadChannel ? { uploadChannel } : {}),
  });
  const rawUrl = result.publicUrl?.trim() || result.src;
  const url = new URL(rawUrl, `${config.baseUrl}/`);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Cloudflare Image upload returned an invalid URL');
  }
  return url.href;
}
