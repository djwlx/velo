import { IconFolderOpen, IconImage, IconVideo } from '@douyinfe/semi-icons';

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
      </div>
    </main>
  );
}
