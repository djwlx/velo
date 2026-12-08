import {
  IconCloud,
  IconGridSquare,
  IconShield,
  IconUserCircle,
  IconUserGroup,
} from '@douyinfe/semi-icons';
import type { SidebarSection } from '../types';

export const settingSidebarConfig: SidebarSection[] = [
  {
    title: '基本设置',
    items: [{ href: '/setting/me', label: '用户信息', icon: IconUserCircle }],
  },
  {
    title: '管理员设置',
    roles: ['admin'],
    items: [
      { href: '/setting/dashboard', label: '仪表盘', icon: IconGridSquare },
      { href: '/setting/accounts', label: '账户配置', icon: IconCloud },
      { href: '/setting/users', label: '用户管理', icon: IconUserGroup },
      { href: '/setting/roles', label: '角色管理', icon: IconShield },
    ],
  },
];
