import { IconFolderOpen, IconImage, IconVideo } from '@douyinfe/semi-icons';

import { ShortcutCard } from './components/ShortcutCard';
import styles from './index.module.scss';

export function Home() {
  return (
    <main className={styles.page}>
      <div className={styles.grid}>
        <ShortcutCard
          href="/115-files"
          title="文件管理"
          description="浏览 115 网盘文件"
          icon={IconFolderOpen}
          tone="blue"
        />
        <ShortcutCard
          href="/random-pic"
          title="随机图片"
          description="全屏看图，支持缩放"
          icon={IconImage}
          tone="purple"
        />
        <ShortcutCard
          href="/random-video"
          title="随机视频"
          description="全屏刷视频，滑动切换"
          icon={IconVideo}
          tone="orange"
        />
      </div>
    </main>
  );
}
