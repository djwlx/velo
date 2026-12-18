import { Button, Card, Space, Switch, Tag } from '@douyinfe/semi-ui';

import type { PicAutoUpdateStatus } from '@/services/integration';

import styles from './auto-update-card.module.scss';

const dateTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function formatTime(value: number | null | undefined): string {
  return value ? dateTimeFormatter.format(new Date(value)) : '暂无';
}

export function AutoUpdateCard({
  status,
  toggling,
  togglingMailNotify,
  togglingMessageNotify,
  starting,
  onToggleEnabled,
  onToggleMailNotify,
  onToggleMessageNotify,
  onRunNow,
}: {
  status: PicAutoUpdateStatus | null;
  toggling: boolean;
  togglingMailNotify: boolean;
  togglingMessageNotify: boolean;
  starting: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  onToggleMailNotify: (enabled: boolean) => void;
  onToggleMessageNotify: (enabled: boolean) => void;
  onRunNow: () => void;
}) {
  const enabled = status?.enabled ?? false;
  const providerCount = status?.providers.length ?? 0;
  const running = status?.running ?? false;

  return (
    <Card bordered={false} title="自动更新">
      <div className={styles.content}>
        <Space wrap>
          <Space>
            <Switch
              checked={enabled}
              loading={toggling}
              aria-label="启用自动更新"
              onChange={onToggleEnabled}
            />
            <span>启用自动更新</span>
          </Space>
          <Space>
            <Switch
              checked={status?.mailNotify ?? false}
              loading={togglingMailNotify}
              aria-label="邮件通知"
              onChange={onToggleMailNotify}
            />
            <span>邮件通知</span>
          </Space>
          <Space>
            <Switch
              checked={status?.messageNotify ?? false}
              loading={togglingMessageNotify}
              aria-label="消息通知"
              onChange={onToggleMessageNotify}
            />
            <span>消息通知</span>
          </Space>
          <Button
            type="primary"
            loading={starting}
            disabled={providerCount === 0 || running}
            onClick={onRunNow}
          >
            立即执行
          </Button>
          <Tag color={running ? 'blue' : 'grey'}>
            {running ? '运行中' : '空闲'}
          </Tag>
          <Tag>{providerCount} 个提供方</Tag>
        </Space>

        <p className={styles.hint}>
          开启后会立即缓存当天所选提供方数据，后续每天自动更新并覆盖最近两天的全部时间段；开启邮件通知后，更新完成会发送邮件给管理员，开启消息通知后会通过
          AstrBot 向配置的收件人发送更新结果和最多 5 张不重复的随机更新图片。
        </p>

        <div className={styles.meta}>
          <span>上次执行：{formatTime(status?.lastRunAt)}</span>
          <span>
            下次执行：{enabled ? formatTime(status?.nextRunAt) : '未启用'}
          </span>
        </div>
      </div>
    </Card>
  );
}
