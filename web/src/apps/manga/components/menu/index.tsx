import { useEffect } from 'react';
import { IconBook, IconSearch, IconSync } from '@douyinfe/semi-icons';
import { Nav, SideSheet } from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

import { useSidebar } from '@/stores/sidebar';

import styles from './index.module.scss';

const NAV_ITEMS = [
  {
    itemKey: '/manga/local',
    text: '本地漫画',
    icon: <IconBook />,
  },
  {
    itemKey: '/manga/search',
    text: '搜索在线',
    icon: <IconSearch />,
  },
  {
    itemKey: '/manga/follow',
    text: '追更',
    icon: <IconSync />,
  },
];

interface MangaNavProps {
  className?: string;
  /** 导航跳转后的回调，用于关闭移动端 sheet */
  onNavigate?: () => void;
}

function MangaNav({ className, onNavigate }: MangaNavProps) {
  const [location, setLocation] = useLocation();
  const activeKey = NAV_ITEMS.find(
    (item) =>
      location === item.itemKey || location.startsWith(`${item.itemKey}/`)
  )?.itemKey;

  return (
    <Nav
      aria-label="漫画管理导航"
      mode="vertical"
      className={className}
      items={NAV_ITEMS}
      selectedKeys={activeKey ? [activeKey] : []}
      onSelect={({ itemKey }) => {
        if (typeof itemKey === 'string' && itemKey.startsWith('/manga/')) {
          setLocation(itemKey);
          onNavigate?.();
        }
      }}
    />
  );
}

export function MangaMenu() {
  const open = useSidebar((state) => state.open);
  const register = useSidebar((state) => state.register);
  const closeSidebar = useSidebar((state) => state.closeSidebar);

  // 注册到全局 sidebar store，全局 Header 据此展示侧边栏入口按钮
  useEffect(() => register('manga'), [register]);

  return (
    <>
      <MangaNav className={styles.menu} />
      <SideSheet
        title="漫画管理"
        placement="left"
        width={300}
        visible={open}
        onCancel={closeSidebar}
      >
        <MangaNav className={styles.sheetNav} onNavigate={closeSidebar} />
      </SideSheet>
    </>
  );
}
