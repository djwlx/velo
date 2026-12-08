import type { ReactNode } from 'react';
import { Layout } from '@douyinfe/semi-ui';

import { Sidebar } from '@/layout/sidebar';

import styles from './layout.module.scss';

const { Sider, Content } = Layout;

export function SettingLayout({ children }: { children: ReactNode }) {
  return (
    <Layout className={styles.layout}>
      <Sider className={styles.sider}>
        <Sidebar />
      </Sider>
      <Content className={styles.content}>{children}</Content>
    </Layout>
  );
}
