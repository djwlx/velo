import { type ReactNode } from 'react';

import { GalleryMenu } from '../menu';
import styles from './index.module.scss';

export function ExternalGalleryLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.layout}>
      <div className={styles.side}>
        <GalleryMenu />
      </div>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
