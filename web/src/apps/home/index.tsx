import {
  IconBook,
  IconFolderOpen,
  IconGallery,
  IconImage,
  IconListView,
  IconTerminal,
  IconVideo,
} from '@douyinfe/semi-icons';
import { Typography } from '@douyinfe/semi-ui';

import { useUser } from '@/stores/user';
import { hasPermission } from '@/utils/permission';
import type { PermissionRequirement } from '@/utils/permission';

import styles from './index.module.scss';
import { AppCard } from './components/app-card';

import type { ReactNode } from 'react';

type ShortcutCardTone = 'blue' | 'purple' | 'orange' | 'green';

interface ShortcutCard {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
  tone: ShortcutCardTone;
  permission?: PermissionRequirement;
}

interface ShortcutSection {
  title: string;
  items: ShortcutCard[];
}

const SECTIONS: ShortcutSection[] = [
  {
    title: '媒体浏览',
    items: [
      {
        href: '/random-pic',
        title: '随机图片',
        description: '全屏看图，支持缩放',
        icon: <IconImage />,
        tone: 'purple',
      },
      {
        href: '/random-video',
        title: '随机视频',
        description: '全屏刷视频，滑动切换',
        icon: <IconVideo />,
        tone: 'orange',
      },
      {
        href: '/external-gallery',
        title: '外部图库',
        description: '浏览随机图片、相册与喜欢的图片',
        icon: <IconGallery />,
        tone: 'blue',
        permission: 'admin',
      },
    ],
  },
  {
    title: '内容管理',
    items: [
      {
        href: '/115-files',
        title: '文件管理',
        description: '浏览 115 网盘文件',
        icon: <IconFolderOpen />,
        tone: 'blue',
        permission: 'admin',
      },
      {
        href: '/manga/local',
        title: '漫画管理',
        description: '整理本地漫画、搜索在线并追更下载',
        icon: <IconBook />,
        tone: 'green',
        permission: 'admin',
      },
    ],
  },
  {
    title: '系统运维',
    items: [
      {
        href: '/tasks',
        title: '任务管理',
        description: '查看缓存、打标签与下载任务进度',
        icon: <IconListView />,
        tone: 'purple',
        permission: 'admin',
      },
      {
        href: '/system-logs',
        title: '系统日志',
        description: '查看系统运行日志，按等级筛选',
        icon: <IconTerminal />,
        tone: 'green',
        permission: 'admin',
      },
    ],
  },
];

export function Home() {
  const initialized = useUser((state) => state.initialized);
  const permissions = useUser((state) => state.permissions);

  const visibleSections = SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => {
      if (!item.permission) return true;
      return initialized && hasPermission(permissions, item.permission);
    }),
  })).filter((section) => section.items.length > 0);

  return (
    <main className={styles.page}>
      {visibleSections.length > 0
        ? visibleSections.map((section) => (
            <section key={section.title} className={styles.section}>
              <Typography.Title heading={5} className={styles.sectionTitle}>
                {section.title}
              </Typography.Title>
              <div className={styles.grid}>
                {section.items.map((item) => (
                  <AppCard key={item.href} {...item} />
                ))}
              </div>
            </section>
          ))
        : null}
    </main>
  );
}
