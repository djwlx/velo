import { useState } from 'react';
import { IconBook } from '@douyinfe/semi-icons';
import { TabPane, Tabs } from '@douyinfe/semi-ui';

import { withAuth } from '@/components/permission';

import { LocalPanel } from './components/local-panel';
import { SearchPanel } from './components/search-panel';
import styles from './index.module.scss';

type MangaTab = 'search' | 'local';

function MangaManagementPage() {
  const [activeTab, setActiveTab] = useState<MangaTab>('search');
  const [libraryVersion, setLibraryVersion] = useState(0);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <IconBook size="large" aria-hidden="true" />
          <div>
            <h1>漫画管理</h1>
            <p>搜索在线漫画并下载到本地，或查看已保存的本地漫画</p>
          </div>
        </div>
      </header>
      <Tabs
        type="line"
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as MangaTab)}
      >
        <TabPane itemKey="search" tab="搜索">
          <SearchPanel
            onDownloadStarted={() => setLibraryVersion((value) => value + 1)}
          />
        </TabPane>
        <TabPane itemKey="local" tab="本地漫画">
          <LocalPanel refreshKey={libraryVersion} />
        </TabPane>
      </Tabs>
    </main>
  );
}

export default withAuth(MangaManagementPage, { permission: 'admin' });
