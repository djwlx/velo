import { request } from '@/utils/request';

import type { GetSystemLogsParams, SystemLogsPage } from './types';

export const getSystemLogs = ({
  date,
  level,
  page,
  pageSize,
  signal,
}: GetSystemLogsParams = {}) => {
  const params = new URLSearchParams();
  if (date) params.set('date', date);
  if (level) params.set('level', level);
  if (page) params.set('page', String(page));
  if (pageSize) params.set('pageSize', String(pageSize));
  const query = params.toString();
  return request<SystemLogsPage>(`/logs${query ? `?${query}` : ''}`, {
    toast: false,
    signal,
  });
};

export type * from './types';
