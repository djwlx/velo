import { useState } from 'react';
import { IconBook } from '@douyinfe/semi-icons';
import { TabPane, Tabs } from '@douyinfe/semi-ui';

import { withAuth } from '@/components/permission';

import { LocalPanel } from './components/local-panel';
import { SearchPanel } from './components/search-panel';
import styles from './index.module.scss';

type MangaTab = 'search' | 'local';

function MangaManagementPage() {
  const [activeTab, setActiveTab] = useState<MangaTab>('local');

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <IconBook size="large" aria-hidden="true" />
          <div>
            <h1>漫画管理</h1>
            <p>
              以本地漫画库为主，可配置目录扫描、刮削元信息并关联在线来源追更
            </p>
          </div>
        </div>
      </header>
      <Tabs
        type="line"
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as MangaTab)}
      >
        <TabPane itemKey="local" tab="本地漫画">
          <LocalPanel />
        </TabPane>
        <TabPane itemKey="search" tab="搜索在线">
          <SearchPanel />
        </TabPane>
      </Tabs>
    </main>
  );
}

export default withAuth(MangaManagementPage, { permission: 'admin' });
