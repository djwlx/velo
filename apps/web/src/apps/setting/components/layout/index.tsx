import { type ReactNode } from 'react';

import styles from './index.module.scss';
import { SettingMenu } from '../menu';

export function SettingLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.layout}>
      <div className={styles.menu}>
        <SettingMenu />
      </div>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
