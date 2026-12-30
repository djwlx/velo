import type { ReactNode } from 'react';
import { Avatar, Badge, Button, Card } from '@douyinfe/semi-ui';
import { IconSetting, IconUser } from '@douyinfe/semi-icons';

import styles from './index.module.scss';

export type ProviderStatus = 'success' | 'error' | 'idle' | 'loading';

interface ProviderItemProps {
  name: string;
  avatar?: string | null;
  info?: string;
  icon?: ReactNode;
  status?: ProviderStatus;
  onConfigClick?: () => void;
}

const STATUS_BADGE: Record<
  ProviderStatus,
  'success' | 'danger' | 'tertiary'
> = {
  success: 'success',
  error: 'danger',
  idle: 'tertiary',
  loading: 'tertiary',
};

const STATUS_LABEL: Record<ProviderStatus, string> = {
  success: '已连通',
  error: '连接失败',
  idle: '未配置',
  loading: '检测中',
};

export function ProviderItem(props: ProviderItemProps) {
  const { name, avatar, info, icon, status = 'idle', onConfigClick } = props;
  return (
    <Card
      shadows="hover"
      title={name}
      headerLine={false}
      headerExtraContent={
        <span title={STATUS_LABEL[status]} aria-label={STATUS_LABEL[status]}>
          <Badge dot theme="solid" type={STATUS_BADGE[status]} />
        </span>
      }
      style={{ width: 300 }}
    >
      <div className={styles.content}>
        <div className={styles.info}>
          <Avatar size="small" src={avatar || undefined} color="light-blue">
            {icon ?? <IconUser />}
          </Avatar>
          {info ?? '未登录'}
        </div>
        {onConfigClick && (
          <Button
            theme="outline"
            type="tertiary"
            icon={<IconSetting />}
            onClick={onConfigClick}
            aria-label={`配置 ${name}`}
          />
        )}
      </div>
    </Card>
  );
}
