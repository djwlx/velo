import { type ReactNode } from 'react';

import styles from './index.module.scss';
import { MangaMenu } from '../menu';

export function MangaLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.layout}>
      <div className={styles.side}>
        <MangaMenu />
      </div>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
