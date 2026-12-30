import {
  IconBook,
  IconFolderOpen,
  IconGallery,
  IconImage,
  IconListView,
  IconTerminal,
  IconVideo,
} from '@douyinfe/semi-icons';

import styles from './index.module.scss';
import { AppCard } from './components/app-card';

export function Home() {
  return (
    <main className={styles.page}>
      <div className={styles.grid}>
        <AppCard
          href="/115-files"
          title="文件管理"
          description="浏览 115 网盘文件"
          icon={<IconFolderOpen />}
          tone="blue"
        />
        <AppCard
          href="/random-pic"
          title="随机图片"
          description="全屏看图，支持缩放"
          icon={<IconImage />}
          tone="purple"
        />
        <AppCard
          href="/random-video"
          title="随机视频"
          description="全屏刷视频，滑动切换"
          icon={<IconVideo />}
          tone="orange"
        />
        <AppCard
          href="/external-gallery"
          title="外部图库"
          description="浏览随机图片、相册与喜欢的图片"
          icon={<IconGallery />}
          tone="blue"
        />
        <AppCard
          href="/manga"
          title="漫画搜索"
          description="并行搜索 PicACG、E-Hentai 与禁漫天堂"
          icon={<IconBook />}
          tone="green"
        />
        <AppCard
          href="/system-logs"
          title="系统日志"
          description="查看系统运行日志，按等级筛选"
          icon={<IconTerminal />}
          tone="green"
        />
        <AppCard
          href="/tasks"
          title="任务管理"
          description="查看缓存、打标签与下载任务进度"
          icon={<IconListView />}
          tone="purple"
        />
      </div>
    </main>
  );
}
