import type { SemiIconComponent } from '@/lib/semi-icon';
import {
  IconArrowRight,
  IconFolderOpen,
  IconImage,
  IconVideo,
} from '@douyinfe/semi-icons';
import clsx from 'clsx';
import { Link } from 'wouter';

import { Card } from '@douyinfe/semi-ui';

import styles from './index.module.scss';

const entries: Array<{
  href: string;
  title: string;
  description: string;
  icon: SemiIconComponent;
  tone: 'blue' | 'purple' | 'orange';
  external: boolean;
}> = [
  {
    href: '/115-files',
    title: '文件管理',
    description: '浏览 115 网盘文件',
    icon: IconFolderOpen,
    tone: 'blue',
    external: false,
  },
  {
    href: '/random-pic',
    title: '随机图片',
    description: '全屏看图，支持缩放',
    icon: IconImage,
    tone: 'purple',
    external: false,
  },
  {
    href: '/random-video',
    title: '随机视频',
    description: '全屏刷视频，滑动切换',
    icon: IconVideo,
    tone: 'orange',
    external: false,
  },
];

export function Home() {
  return (
    <main className={styles.page}>
      <section
        aria-labelledby="home-shortcuts-title"
        className={styles.section}
      >
        <div className={styles.header}>
          <h1 id="home-shortcuts-title" className={styles.title}>
            快捷入口
          </h1>
          <p className={styles.subtitle}>常用功能，一点即达</p>
        </div>

        <div className={styles.grid}>
          {entries.map((entry) => {
            const Icon = entry.icon;
            const content = (
              <Card shadows="hover" className={styles.card}>
                <div className={styles.body}>
                  <span className={clsx(styles.icon, styles[entry.tone])}>
                    <Icon aria-hidden="true" />
                  </span>
                  <div className={styles.text}>
                    <h3 className={styles.cardTitle}>{entry.title}</h3>
                    <p className={styles.cardDescription}>
                      {entry.description}
                    </p>
                  </div>
                  <IconArrowRight className={styles.arrow} aria-hidden="true" />
                </div>
              </Card>
            );

            return entry.external ? (
              <a key={entry.href} href={entry.href} className={styles.link}>
                {content}
              </a>
            ) : (
              <Link key={entry.href} href={entry.href} className={styles.link}>
                {content}
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
