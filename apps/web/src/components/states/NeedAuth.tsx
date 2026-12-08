import { IconLock } from '@douyinfe/semi-icons';
import { useLocation } from 'wouter';

import { Button } from '@douyinfe/semi-ui';

export function NeedAuth() {
  const [location, navigate] = useLocation();

  return (
    <main>
      <div>
        <IconLock />
        <p>请先登录后再访问</p>
      </div>
      <div>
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
      </div>
    </main>
  );
}
