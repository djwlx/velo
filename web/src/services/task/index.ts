import { request } from '@/utils/request';

import type { TaskListPage, TaskListParams, TaskStats } from './types';

export const getTasks = ({
  status,
  type,
  page,
  pageSize,
  signal,
}: TaskListParams = {}) => {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (type) params.set('type', type);
  if (page) params.set('page', String(page));
  if (pageSize) params.set('pageSize', String(pageSize));
  const query = params.toString();
  return request<TaskListPage>(`/tasks${query ? `?${query}` : ''}`, {
    toast: false,
    signal,
  });
};

export const getTaskStats = (options: { signal?: AbortSignal } = {}) =>
  request<TaskStats>('/tasks/stats', {
    toast: false,
    signal: options.signal,
  });

export const deleteTasks = (ids: string[]) =>
  request<{ deleted: number }>('/tasks', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });

export type * from './types';
