import { useEffect } from 'react';
import { useSidebar } from '@/stores/sidebar';
import { useUser } from '@/stores/user';
import {
  IconCloud,
  IconGridSquare,
  IconShield,
  IconUserCircle,
  IconUserGroup,
} from '@douyinfe/semi-icons';
import Nav from '@douyinfe/semi-ui/lib/es/navigation';
import SideSheet from '@douyinfe/semi-ui/lib/es/sideSheet';
import { useLocation } from 'wouter';
import { VersionBadge } from '../version';

import styles from './index.module.scss';

interface SettingNavProps {
  className?: string;
  /** 导航跳转后的回调，用于关闭移动端 sheet */
  onNavigate?: () => void;
}

function SettingNav({ className, onNavigate }: SettingNavProps) {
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
      className={className}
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

export function SettingMenu() {
  const open = useSidebar((state) => state.open);
  const register = useSidebar((state) => state.register);
  const closeSidebar = useSidebar((state) => state.closeSidebar);

  // 注册到全局 sidebar store，全局 Header 据此展示侧边栏入口按钮
  useEffect(() => register('setting'), [register]);

  return (
    <>
      <SettingNav className={styles.menu} />
      <SideSheet
        title="设置"
        placement="left"
        width={300}
        visible={open}
        onCancel={closeSidebar}
      >
        <SettingNav className={styles.sheetNav} onNavigate={closeSidebar} />
      </SideSheet>
    </>
  );
}
