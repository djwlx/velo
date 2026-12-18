import { request } from '@/utils/request';

export type ProviderFieldType = 'text' | 'password' | 'number' | 'boolean';

export type ProviderField = {
  key: string;
  label: string;
  type: ProviderFieldType;
  required?: boolean;
  secret?: boolean;
  placeholder?: string;
  description?: string;
  default?: string | number | boolean;
};

export type ProviderDefinition = {
  id: string;
  name: string;
  description: string;
  login?: 'qrcode';
  fields: ProviderField[];
};

export type ProviderConfig = Record<string, string | number | boolean>;

export type ProviderView = {
  provider: string;
  configured: boolean;
  config: ProviderConfig;
  configuredFields: string[];
  updatedAt: string | null;
};

export type ProvidersResponse = {
  providers: ProviderDefinition[];
  accounts: ProviderView[];
};

export const getProviders = () => request<ProvidersResponse>('/providers');

export const saveProvider = (
  provider: string,
  config: Record<string, unknown>
) =>
  request<ProviderView>(`/providers/${encodeURIComponent(provider)}`, {
    method: 'PUT',
    body: JSON.stringify({ config }),
  });

export const removeProvider = (provider: string) =>
  request<{ provider: string; removed: boolean }>(
    `/providers/${encodeURIComponent(provider)}`,
    { method: 'DELETE' }
  );
