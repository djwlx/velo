import { useEffect } from 'react';
import { IconGallery, IconImage, IconLikeHeart } from '@douyinfe/semi-icons';
import { Nav, SideSheet } from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

import { useSidebar } from '@/stores/sidebar';

import { VIEW_LABELS } from '../../utils';
import styles from './index.module.scss';

const NAV_ITEMS = [
  {
    itemKey: '/external-gallery/images',
    text: VIEW_LABELS.images,
    icon: <IconImage />,
  },
  {
    itemKey: '/external-gallery/folders',
    text: VIEW_LABELS.folders,
    icon: <IconGallery />,
  },
  {
    itemKey: '/external-gallery/favorites',
    text: VIEW_LABELS.favorites,
    icon: <IconLikeHeart />,
  },
];

interface GalleryNavProps {
  className?: string;
  /** 导航跳转后的回调，用于关闭移动端 sheet */
  onNavigate?: () => void;
}

function GalleryNav({ className, onNavigate }: GalleryNavProps) {
  const [location, setLocation] = useLocation();
  const activeKey = NAV_ITEMS.find(
    (item) =>
      location === item.itemKey || location.startsWith(`${item.itemKey}/`)
  )?.itemKey;

  return (
    <Nav
      aria-label="外部图库导航"
      mode="vertical"
      className={className}
      items={NAV_ITEMS}
      selectedKeys={activeKey ? [activeKey] : []}
      onSelect={({ itemKey }) => {
        if (
          typeof itemKey === 'string' &&
          itemKey.startsWith('/external-gallery/')
        ) {
          setLocation(itemKey);
          onNavigate?.();
        }
      }}
    />
  );
}

export function GalleryMenu() {
  const open = useSidebar((state) => state.open);
  const register = useSidebar((state) => state.register);
  const closeSidebar = useSidebar((state) => state.closeSidebar);

  // 注册到全局 sidebar store，全局 Header 据此展示侧边栏入口按钮
  useEffect(() => register('external-gallery'), [register]);

  return (
    <>
      <GalleryNav className={styles.menu} />
      <SideSheet
        title="外部图库"
        placement="left"
        width={300}
        visible={open}
        onCancel={closeSidebar}
      >
        <GalleryNav className={styles.sheetNav} onNavigate={closeSidebar} />
      </SideSheet>
    </>
  );
}
