import Nav from '@douyinfe/semi-ui/lib/es/navigation';
import {
  IconCloud,
  IconGridSquare,
  IconShield,
  IconUserCircle,
  IconUserGroup,
} from '@douyinfe/semi-icons';
import { useLocation } from 'wouter';

import { useUser } from '@/stores/user';
import { VersionBadge } from './VersionBadge';
import styles from './index.module.scss';

interface SidebarProps {
  onNavigate?: () => void;
}

export function Sidebar({ onNavigate }: SidebarProps) {
  const [location, setLocation] = useLocation();
  const roles = useUser((state) => state.roles);
  const isAdmin = roles.some((role) => role.code === 'admin');

  const personalItems = [
    {
      itemKey: '/setting/me',
      text: '用户信息',
      icon: <IconUserCircle />,
    },
  ];

  const adminItems = [
    {
      itemKey: '/setting/dashboard',
      text: '仪表盘',
      icon: <IconGridSquare />,
    },
    {
      itemKey: '/setting/providers',
      text: '提供商',
      icon: <IconCloud />,
    },
    {
      itemKey: '/setting/users',
      text: '用户管理',
      icon: <IconUserGroup />,
    },
    {
      itemKey: '/setting/roles',
      text: '角色管理',
      icon: <IconShield />,
    },
  ];

  const items = [
    {
      itemKey: 'personal',
      text: '个人设置',
      items: personalItems,
    },
    ...(isAdmin
      ? [
          {
            itemKey: 'admin',
            text: '管理员设置',
            items: adminItems,
          },
        ]
      : []),
  ];

  const allItems = [...personalItems, ...(isAdmin ? adminItems : [])];
  const activeKey = allItems.find(
    (item) =>
      location === item.itemKey || location.startsWith(`${item.itemKey}/`)
  )?.itemKey;

  return (
    <Nav
      key={isAdmin ? 'admin' : 'user'}
      aria-label="设置导航"
      mode="vertical"
      className={styles.nav}
      items={items}
      defaultOpenKeys={isAdmin ? ['personal', 'admin'] : ['personal']}
      selectedKeys={activeKey ? [activeKey] : []}
      onSelect={({ itemKey }) => {
        if (typeof itemKey === 'string' && itemKey.startsWith('/setting/')) {
          setLocation(itemKey);
          onNavigate?.();
        }
      }}
      footer={<VersionBadge />}
    />
  );
}
