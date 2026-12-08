import type { SemiIconComponent } from '@/lib/semi-icon';
import {
  IconArrowRight,
  IconFolderOpen,
  IconImage,
  IconVideo,
} from '@douyinfe/semi-icons';
import { Link } from 'wouter';

import { Card } from '@douyinfe/semi-ui';



const entries: Array<{
  href: string;
  title: string;
  description: string;
  icon: SemiIconComponent;
  external: boolean;
}> = [
  {
    href: '/files',
    title: '文件管理',
    description: '浏览 115网盘和本地文件',
    icon: IconFolderOpen,
    external: false,
  },
  {
    href: '/random-video',
    title: '随机视频',
    description: '全屏刷视频，滑动切换',
    icon: IconVideo,
    external: false,
  },
  {
    href: '/random-pic',
    title: '随机图片',
    description: '全屏看图，支持缩放',
    icon: IconImage,
    external: false,
  },
];

export function Home() {
  return (
    <main >
      <section
        aria-labelledby="home-shortcuts-title"
        
      >
        <div >
          <h1 id="home-shortcuts-title" >
            快捷入口
          </h1>
          <p >常用功能，一点即达</p>
        </div>
        <div >
          {entries.map((entry) => {
            const content = (
              <Card >
                <div >
                  <div >
                    <div >
                      <entry.icon
                        
                        aria-hidden="true"
                      />
                    </div>
                    <div >
                      <h3>{entry.title}</h3>
                      <p>{entry.description}</p>
                    </div>
                    <IconArrowRight
                      
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </Card>
            );

            return entry.external ? (
              <a key={entry.href} href={entry.href} >
                {content}
              </a>
            ) : (
              <Link key={entry.href} href={entry.href} >
                {content}
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
