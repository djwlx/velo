import { IconLoading } from '@douyinfe/semi-icons';

import styles from '../states.module.scss';

export function Loading() {
  return (
    <main className={styles.state}>
      <IconLoading spin size="large" />
    </main>
  );
}
