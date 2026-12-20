import { IconLock } from '@douyinfe/semi-icons';
import { Button, Space, Typography } from '@douyinfe/semi-ui';
import { useLocation } from 'wouter';

import { StateShell } from '../state-shell';

export function NeedAuth() {
  const [location, navigate] = useLocation();

  return (
    <StateShell>
      <Space vertical align="center" spacing="medium">
        <IconLock size="extra-large" />
        <Typography.Text>请先登录后再访问</Typography.Text>
        <Space>
          <Button
            theme="outline"
            type="tertiary"
            onClick={() => window.history.back()}
          >
            返回上一层
          </Button>
          <Button
            onClick={() =>
              navigate(`/login?redirect=${encodeURIComponent(location)}`)
            }
          >
            去登录
          </Button>
        </Space>
      </Space>
    </StateShell>
  );
}
