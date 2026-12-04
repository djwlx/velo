import { request } from '@/utils/request';

export type AccountFieldType = 'text' | 'password' | 'number' | 'boolean';

export type AccountField = {
  key: string;
  label: string;
  type: AccountFieldType;
  required?: boolean;
  secret?: boolean;
  placeholder?: string;
  description?: string;
  default?: string | number | boolean;
};

export type AccountProvider = {
  id: string;
  name: string;
  description: string;
  login?: 'qrcode';
  fields: AccountField[];
};

export type AccountConfig = Record<string, string | number | boolean>;

export type AccountView = {
  provider: string;
  configured: boolean;
  config: AccountConfig;
  configuredFields: string[];
  updatedAt: string | null;
};

export type AccountsResponse = {
  providers: AccountProvider[];
  accounts: AccountView[];
};

export const getAccounts = () => request<AccountsResponse>('/accounts');

export const saveAccount = (
  provider: string,
  config: Record<string, unknown>
) =>
  request<AccountView>(`/accounts/${encodeURIComponent(provider)}`, {
    method: 'PUT',
    body: JSON.stringify({ config }),
  });

export const removeAccount = (provider: string) =>
  request<{ provider: string; removed: boolean }>(
    `/accounts/${encodeURIComponent(provider)}`,
    { method: 'DELETE' }
  );
