import { Typography } from '@douyinfe/semi-ui';

import styles from '../states.module.scss';

export function NotFound() {
  return (
    <main className={styles.state}>
      <Typography.Text>Not Found</Typography.Text>
    </main>
  );
}
