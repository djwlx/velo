import { request } from '@/utils/request';

export interface AdminDashboardStats {
  cachedRandomPicCount: number;
  cachedRandomVideoCount: number;
}

export const getAdminDashboardStats = () =>
  request<AdminDashboardStats>('/dashboard');
