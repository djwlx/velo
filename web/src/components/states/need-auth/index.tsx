import { IconLock } from '@douyinfe/semi-icons';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Space from '@douyinfe/semi-ui/lib/es/space';
import Typography from '@douyinfe/semi-ui/lib/es/typography';
import { useLocation } from 'wouter';

import styles from '../states.module.scss';

export function NeedAuth() {
  const [location, navigate] = useLocation();

  return (
    <main className={styles.state}>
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
    </main>
  );
}
