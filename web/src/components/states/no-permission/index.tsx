import { IconAlertCircle } from '@douyinfe/semi-icons';
import Space from '@douyinfe/semi-ui/lib/es/space';
import Typography from '@douyinfe/semi-ui/lib/es/typography';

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
