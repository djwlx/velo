import { Avatar, Button, Card } from '@douyinfe/semi-ui';

import styles from './index.module.scss';
import { IconSetting } from '@douyinfe/semi-icons';

interface ProviderItemProps {
  name: string;
  avatar?: string;
  info?: string;
  loading?: boolean;
  onConfigClick?: () => void;
}
export function ProviderItem(props: ProviderItemProps) {
  const { name, avatar, info, loading, onConfigClick } = props;
  return (
    <Card
      loading={loading}
      shadows="hover"
      title={name}
      headerLine={false}
      style={{ width: 300 }}
    >
      <div className={styles.content}>
        <div className={styles.info}>
          <Avatar size="small" src={avatar} />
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
