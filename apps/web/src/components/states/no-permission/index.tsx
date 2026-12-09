import { IconAlertCircle } from '@douyinfe/semi-icons';
import { Space, Typography } from '@douyinfe/semi-ui';

import styles from '../states.module.scss';

export function NoPermission() {
  return (
    <main className={styles.state}>
      <Space vertical align="center" spacing="medium">
        <IconAlertCircle size="extra-large" />
        <Typography.Text>无权限访问</Typography.Text>
      </Space>
    </main>
  );
}
