import { useState, type ReactNode } from 'react';
import { Layout, Button } from '@douyinfe/semi-ui';
import { IconMenu } from '@douyinfe/semi-icons';

import { Sidebar } from './sidebar';

import { SidebarSheet } from './SidebarSheet';
import styles from './layout.module.scss';

const { Sider, Content } = Layout;

export function SettingLayout({ children }: { children: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <Layout className={styles.layout}>
      <Sider className={styles.sider}>
        <Sidebar />
      </Sider>
      <Content className={styles.content}>
        <Button
          className={styles.menuButton}
          icon={<IconMenu />}
          onClick={() => setSidebarOpen(true)}
        >
          设置导航
        </Button>
        {children}
      </Content>
      <SidebarSheet open={sidebarOpen} onOpenChange={setSidebarOpen} />
    </Layout>
  );
}
