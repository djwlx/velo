import type { ReactNode } from 'react';

import styles from './index.module.scss';

export function StateShell({ children }: { children: ReactNode }) {
  return <main className={styles.state}>{children}</main>;
}
