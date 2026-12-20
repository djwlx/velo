import { IconAlertCircle } from '@douyinfe/semi-icons';
import { Space, Typography } from '@douyinfe/semi-ui';

import { StateShell } from '../state-shell';

export function NoPermission() {
  return (
    <StateShell>
      <Space vertical align="center" spacing="medium">
        <IconAlertCircle size="extra-large" />
        <Typography.Text>无权限访问</Typography.Text>
      </Space>
    </StateShell>
  );
}
