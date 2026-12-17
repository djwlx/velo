import { request } from '@/utils/request';

export type PicProviderCategory = 1 | 2;

export interface PicProviderSummary {
  provider: string;
  providerName: string;
  category: PicProviderCategory;
  enabled: boolean;
}

export interface PicProviderStatus extends PicProviderSummary {
  available: boolean;
}

export type PicProviderRow = PicProviderSummary & {
  available: boolean | null;
};

export const getPicProviderList = () =>
  request<PicProviderSummary[]>('/integration/pic/providers/list');

export const getPicProviderStatus = (
  provider: string,
  options: { signal?: AbortSignal } = {}
) =>
  request<PicProviderStatus[]>(
    `/integration/pic/providers?provider=${encodeURIComponent(provider)}`,
    { toast: false, signal: options.signal }
  );
